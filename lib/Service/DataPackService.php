<?php

declare(strict_types=1);

namespace OCA\Phos\Service;

use OCP\Files\IAppData;
use OCP\Files\NotFoundException;
use OCP\Files\SimpleFS\ISimpleFolder;
use OCP\Http\Client\IClientService;
use OCP\IAppConfig;
use OCP\ITempManager;

/**
 * Data that is too big for the app archive and only some features need, downloaded on demand:
 * an admin confirms in the feature ("Phos needs the sentence analysis data … download now?"),
 * the server fetches the pack (or the admin uploads it by hand, for servers without internet)
 * and unpacks it into the app's data folder (appdata_<id>/phos/datapack-<id>/), where it
 * survives app updates. A pack is checked against the sha256 pinned here before anything of it
 * is used, so neither the download URL (app config `datapack_url_<id>`) nor an upload can
 * bring in other files.
 *
 * A pack: an uncompressed tar (dev/build-data-pack.py), manifest.json + <id>/<file>.
 * Data shipped inside the app folder (data/<id>/, a development checkout) is used first.
 */
class DataPackService {
	public const PACKS = [
		'syntax' => [
			'version' => 1,
			'size' => 14376960,
			'sha256' => 'd6349f149f7f4fcde7bc29fd99f8850c57612f72457f51f87023c59c41927316',
			'url' => 'https://github.com/GermanSwordModules/Phos-Nextcloud/releases/download/data-syntax-1/phos-data-syntax-1.tar',
			'source' => 'Macula Greek / Macula Hebrew (Clear Bible, Biblica), CC BY 4.0',
			'files' => '#^[1-4]?[A-Za-z]+\.\d{1,3}\.json\.gz$#',
		],
	];

	private string|false $bundledRoot;

	public function __construct(
		private IAppData $appData,
		private IClientService $clients,
		private ITempManager $temp,
		private IAppConfig $config,
	) {
		$this->bundledRoot = realpath(__DIR__ . '/../../data');
	}

	private static function pack(string $id): array {
		if (!isset(self::PACKS[$id])) {
			throw new NotFound("no data pack $id");
		}
		return self::PACKS[$id];
	}

	public function url(string $id): string {
		return $this->config->getValueString('phos', 'datapack_url_' . $id, self::pack($id)['url']);
	}

	private function folder(string $id): ?ISimpleFolder {
		try {
			return $this->appData->getFolder('datapack-' . $id);
		} catch (NotFoundException) {
			return null;
		}
	}

	/** 'bundled' (in the app folder), 'installed' (downloaded) or 'missing' */
	public function state(string $id): string {
		self::pack($id);
		if ($this->bundledRoot !== false && is_dir($this->bundledRoot . '/' . $id)) {
			return 'bundled';
		}
		$dir = $this->folder($id);
		return $dir !== null && $dir->fileExists('manifest.json') ? 'installed' : 'missing';
	}

	public function status(): array {
		$out = [];
		foreach (self::PACKS as $id => $p) {
			$out[] = ['id' => $id, 'version' => $p['version'], 'size' => $p['size'],
				'source' => $p['source'], 'url' => $this->url($id), 'state' => $this->state($id)];
		}
		return $out;
	}

	/**
	 * One file of a pack: [stream, size] or null. $name is a bare file name the pack's pattern
	 * allows (so never a path).
	 *
	 * @return array{0: resource, 1: int}|null
	 */
	public function open(string $id, string $name): ?array {
		$p = self::pack($id);
		if (!preg_match($p['files'], $name)) {
			return null;
		}
		if ($this->bundledRoot !== false && is_dir($this->bundledRoot . '/' . $id)) {
			$full = $this->bundledRoot . '/' . $id . '/' . $name;
			return is_file($full) ? [fopen($full, 'rb'), (int)filesize($full)] : null;
		}
		$dir = $this->folder($id);
		if ($dir === null || !$dir->fileExists('manifest.json') || !$dir->fileExists($name)) {
			return null;
		}
		$f = $dir->getFile($name);
		return [$f->read(), $f->getSize()];
	}

	/** downloads the pack from its URL and installs it */
	public function download(string $id): array {
		$p = self::pack($id);
		@set_time_limit(0);
		$tmp = $this->temp->getTemporaryFile('.tar');
		try {
			$this->clients->newClient()->get($this->url($id), [
				'sink' => $tmp,
				'timeout' => 600,
				'headers' => ['User-Agent' => 'Phos-Nextcloud'],
			]);
		} catch (\Throwable $e) {
			@unlink($tmp);
			throw new \RuntimeException('download failed: ' . $e->getMessage());
		}
		try {
			return $this->install($id, $tmp);
		} finally {
			@unlink($tmp);
		}
	}

	/** checks a pack file (downloaded or uploaded) against the pinned hash and unpacks it */
	public function install(string $id, string $file): array {
		$p = self::pack($id);
		@set_time_limit(0);
		if (!is_file($file) || filesize($file) !== $p['size'] || hash_file('sha256', $file) !== $p['sha256']) {
			throw new \InvalidArgumentException('not the expected data pack (size or checksum differ)');
		}
		try {
			$this->appData->getFolder('datapack-' . $id)->delete();
		} catch (NotFoundException) {
		}
		$dir = $this->appData->newFolder('datapack-' . $id);
		$manifest = null;
		$n = 0;
		foreach (self::tarEntries($file) as [$name, $data]) {
			if ($name === 'manifest.json') {
				$manifest = $data;
			} elseif (str_starts_with($name, $id . '/') && preg_match($p['files'], substr($name, strlen($id) + 1))) {
				$dir->newFile(substr($name, strlen($id) + 1), $data);
				$n++;
			}
		}
		if ($manifest === null || $n === 0) {
			$dir->delete();
			throw new \InvalidArgumentException('data pack is empty');
		}
		// written last: a half-unpacked pack never counts as installed
		$dir->newFile('manifest.json', $manifest);
		return ['id' => $id, 'state' => 'installed', 'files' => $n];
	}

	public function remove(string $id): void {
		self::pack($id);
		$dir = $this->folder($id);
		$dir?->delete();
	}

	/**
	 * The regular files of a ustar archive, [name, bytes] each.
	 *
	 * @return \Generator<array{0: string, 1: string}>
	 */
	public static function tarEntries(string $file): \Generator {
		$fh = fopen($file, 'rb');
		try {
			while (($head = fread($fh, 512)) !== false && strlen($head) === 512 && trim($head, "\0") !== '') {
				$name = rtrim(substr($head, 0, 100), "\0");
				$prefix = rtrim(substr($head, 345, 155), "\0");
				if (substr($head, 257, 5) === 'ustar' && $prefix !== '') {
					$name = $prefix . '/' . $name;
				}
				$size = octdec(trim(substr($head, 124, 12), " \0"));
				$type = $head[156];
				$data = $size > 0 ? fread($fh, $size) : '';
				if ($data === false || strlen($data) !== $size) {
					throw new \InvalidArgumentException('truncated data pack');
				}
				if ($size % 512) {
					fread($fh, 512 - $size % 512);
				}
				if (($type === '0' || $type === "\0") && !str_contains($name, '..')) {
					yield [$name, $data];
				}
			}
		} finally {
			fclose($fh);
		}
	}
}
