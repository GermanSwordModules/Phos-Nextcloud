<?php

declare(strict_types=1);

namespace OCA\Phos\Controller;

use OCA\Phos\Sync\RecordStore;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\DataResponse;
use OCP\AppFramework\Http\StreamResponse;
use OCP\Files\File;
use OCP\Files\IRootFolder;
use OCP\IRequest;
use OCP\IUserSession;

/**
 * Files of a shared collection for its members (docs/protocol.md §11).
 *
 * File sets stay in the owner's storage below Phos/. A member may read a
 * file only when it belongs to a live record of the collection:
 *   Module/<set>/…, E-Books/<set>/…, Praesentationen/<set>/…  → a module /
 *   ebook / presAssets record with key <type>:<set> in that collection;
 *   .records/<type>/<f> → the content file ({"$file": …}) of a live <type>
 *                record of the collection, read from the storage of the
 *                user who wrote that record (so a record can only expose
 *                its writer's own file).
 * Nothing else of the owner's Phos/ folder is reachable.
 */
class FilesController extends Controller {
	private const AREAS = ['Module' => 'module', 'E-Books' => 'ebook', 'Praesentationen' => 'presAssets'];
	private const SAFE_TYPES = [
		'pdf' => 'application/pdf', 'epub' => 'application/epub+zip', 'json' => 'application/json',
		'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'gif' => 'image/gif', 'webp' => 'image/webp',
		'mp3' => 'audio/mpeg', 'ogg' => 'audio/ogg', 'mp4' => 'video/mp4', 'webm' => 'video/webm',
		'conf' => 'text/plain; charset=utf-8', 'txt' => 'text/plain; charset=utf-8',
	];

	public function __construct(
		string $appName,
		IRequest $request,
		private IUserSession $session,
		private RecordStore $store,
		private IRootFolder $root,
	) {
		parent::__construct($appName, $request);
	}

	#[NoAdminRequired]
	#[NoCSRFRequired]
	public function get(string $collection, string $path) {
		$uid = $this->session->getUser()?->getUID();
		if ($uid === null || !in_array($collection, $this->store->readableCollections($uid), true)) {
			return new DataResponse(['error' => 'no access'], Http::STATUS_FORBIDDEN);
		}
		$info = $this->store->getCollection($collection);
		$parts = explode('/', $path);
		if ($info === null || in_array('..', $parts, true) || in_array('', $parts, true) || count($parts) < 2) {
			return new DataResponse(['error' => 'bad path'], Http::STATUS_BAD_REQUEST);
		}
		$from = null;   // whose storage the file is read from
		if (isset(self::AREAS[$parts[0]]) && count($parts) >= 3) {
			$rec = $this->store->find($collection, self::AREAS[$parts[0]], self::AREAS[$parts[0]] . ':' . $parts[1]);
			if ($rec !== null && !$rec->deleted) {
				$from = $info['owner'];   // file sets are written by the owner only
			}
		} elseif ($parts[0] === '.records' && count($parts) === 3) {
			// .records/<type>/<file>: the content file of a record, read from
			// the storage of whoever wrote that record
			$from = $this->store->recordFileWriter($collection, $parts[1], 'Phos/' . $path);
		}
		if ($from === null || $from === '') {
			return new DataResponse(['error' => 'not part of this collection'], Http::STATUS_FORBIDDEN);
		}
		try {
			$node = $this->root->getUserFolder($from)->get('Phos/' . $path);
		} catch (\Throwable) {
			return new DataResponse(['error' => 'not found'], Http::STATUS_NOT_FOUND);
		}
		if (!$node instanceof File) {
			return new DataResponse(['error' => 'not a file'], Http::STATUS_NOT_FOUND);
		}
		$resp = new StreamResponse($node->fopen('rb'));
		// Only types that cannot run script in this origin are named; the rest
		// (HTML, SVG, XHTML inside books …) stays a download.
		$ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
		$type = self::SAFE_TYPES[$ext] ?? 'application/octet-stream';
		$resp->addHeader('Content-Type', $type);
		$resp->addHeader('Content-Length', (string)$node->getSize());
		$resp->addHeader('X-Content-Type-Options', 'nosniff');
		$inline = $type !== 'application/octet-stream' && $this->request->getParam('download') === null;
		$name = str_replace(['"', '\\', "\r", "\n"], '', basename($path));
		$resp->addHeader('Content-Disposition', ($inline ? 'inline' : 'attachment') . '; filename="' . $name . '"');
		return $resp;
	}
}
