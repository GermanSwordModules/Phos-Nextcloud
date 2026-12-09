<?php

declare(strict_types=1);

namespace OCA\Phos\Tests\Unit;

use OCA\Phos\Service\DataPackService;
use PHPUnit\Framework\TestCase;

/**
 * The tar reader of the data packs (DataPackService::tarEntries): plain ustar as
 * dev/build-data-pack.py writes it, padding, long names with a prefix, a truncated file.
 * Download, checksum and unpacking into the app data are covered by the smoke test
 * ("data pack on demand") against the running server.
 */
class DataPackTest extends TestCase {
	private function header(string $name, int $size, string $type = '0', string $prefix = ''): string {
		$h = str_pad($name, 100, "\0") . str_pad('0000644', 8, "\0") . str_pad('0000000', 8, "\0")
			. str_pad('0000000', 8, "\0") . str_pad(sprintf('%011o', $size), 12, "\0")
			. str_pad('00000000000', 12, "\0") . '        ' . $type . str_repeat("\0", 100)
			. "ustar\0" . '00' . str_repeat("\0", 32 + 32 + 8 + 8) . str_pad($prefix, 155, "\0");
		$h = str_pad($h, 512, "\0");
		$sum = array_sum(array_map('ord', str_split($h)));
		return substr_replace($h, sprintf('%06o', $sum) . "\0 ", 148, 8);
	}

	private function entry(string $name, string $data, string $type = '0', string $prefix = ''): string {
		$pad = strlen($data) % 512 ? str_repeat("\0", 512 - strlen($data) % 512) : '';
		return $this->header($name, strlen($data), $type, $prefix) . $data . $pad;
	}

	private function tar(string $bytes): string {
		$f = tempnam(sys_get_temp_dir(), 'pack');
		file_put_contents($f, $bytes);
		return $f;
	}

	public function testReadsFilesAndSkipsDirectoriesAndDotDot(): void {
		$f = $this->tar($this->entry('manifest.json', '{"pack":"syntax"}')
			. $this->entry('syntax/', '', '5')
			. $this->entry('syntax/John.3.json.gz', str_repeat('x', 700))
			. $this->entry('../evil', 'no')
			. $this->entry('Gen.1.json.gz', 'gen', '0', 'syntax')
			. str_repeat("\0", 1024));
		$got = iterator_to_array(DataPackService::tarEntries($f), false);
		unlink($f);
		$this->assertSame(['manifest.json', 'syntax/John.3.json.gz', 'syntax/Gen.1.json.gz'], array_column($got, 0));
		$this->assertSame(700, strlen($got[1][1]));
		$this->assertSame('gen', $got[2][1]);
	}

	public function testTruncatedPackFails(): void {
		$f = $this->tar(substr($this->entry('syntax/John.3.json.gz', str_repeat('x', 700)), 0, 800));
		$this->expectException(\InvalidArgumentException::class);
		try {
			iterator_to_array(DataPackService::tarEntries($f));
		} finally {
			unlink($f);
		}
	}

	public function testRealPackIfBuilt(): void {
		$f = __DIR__ . '/../../../build/phos-data-syntax-1.tar';
		if (!is_file($f)) {
			$this->markTestSkipped('build/phos-data-syntax-1.tar not built');
		}
		$p = DataPackService::PACKS['syntax'];
		$this->assertSame($p['size'], filesize($f));
		$this->assertSame($p['sha256'], hash_file('sha256', $f));
		$n = 0;
		foreach (DataPackService::tarEntries($f) as [$name]) {
			$n += preg_match($p['files'], substr($name, 7)) ? 1 : 0;
		}
		$this->assertSame(1189, $n);
	}
}
