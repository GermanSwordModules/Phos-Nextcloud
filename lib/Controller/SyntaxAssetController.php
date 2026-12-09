<?php

declare(strict_types=1);

namespace OCA\Phos\Controller;

use OCA\Phos\Service\DataPackService;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\DataResponse;
use OCP\AppFramework\Http\EmptyContentSecurityPolicy;
use OCP\AppFramework\Http\StreamResponse;
use OCP\IRequest;

/**
 * Serves BVC's `web/syntax/` bundle (syntax.html/css/js) -- this app's own static asset, copied
 * in verbatim by dev/sync-syntax-assets.js, never a file a user uploaded. See
 * FactsAssetController, which this mirrors: that is what makes it safe to serve inline.
 *
 * Under `data/` the same route serves the app's gzipped JSON data, sent as it is with
 * Content-Encoding: gzip (the browser unpacks it): the Macula sentence trees, one file per
 * chapter (data/syntax/<Book>.<chapter>.json.gz, dev/build-syntax-data.py, read by
 * services/syntax.js), and the places and persons of the Bible (data/anatomy/,
 * dev/build-anatomy-data.py, read by anatomy/markers.js). The sentence trees are not in the app
 * archive (13.5 MB): they are a data pack an admin downloads on demand (DataPackService).
 */
class SyntaxAssetController extends Controller {
	private const TYPES = [
		'html' => 'text/html; charset=utf-8', 'css' => 'text/css; charset=utf-8',
		'js' => 'application/javascript; charset=utf-8',
	];

	private string|false $root;
	private string|false $dataRoot;

	public function __construct(string $appName, IRequest $request, private DataPackService $packs) {
		parent::__construct($appName, $request);
		$this->root = realpath(__DIR__ . '/../../syntax-bundle');
		$this->dataRoot = realpath(__DIR__ . '/../../data');
	}

	#[NoAdminRequired]
	#[NoCSRFRequired]
	public function get(string $path) {
		if (str_starts_with($path, 'data/')) {
			return $this->data(substr($path, 5));
		}
		$full = $this->root !== false ? realpath($this->root . '/' . $path) : false;
		if ($full === false || !str_starts_with($full, $this->root . DIRECTORY_SEPARATOR) || !is_file($full)) {
			return new DataResponse(['error' => 'not found'], Http::STATUS_NOT_FOUND);
		}
		$ext = strtolower(pathinfo($full, PATHINFO_EXTENSION));
		$type = self::TYPES[$ext] ?? null;
		if ($type === null) {
			return new DataResponse(['error' => 'not found'], Http::STATUS_NOT_FOUND);
		}
		$resp = new StreamResponse(fopen($full, 'rb'));
		$resp->addHeader('Content-Type', $type);
		$resp->addHeader('Content-Length', (string)filesize($full));
		$resp->cacheFor(3600);
		// StreamResponse defaults to frame-ancestors 'none' (EmptyContentSecurityPolicy::buildPolicy);
		// SyntaxDiagramPanel.vue embeds syntax.html in an <iframe> from this same app/origin.
		// EmptyContentSecurityPolicy (not the OCP ContentSecurityPolicy subclass) makes CSPMiddleware
		// skip merging in the app's own default policy and nonce -- syntax.html's inline bootstrap
		// script has no nonce, so merging would block it regardless of 'unsafe-inline' here.
		$csp = new EmptyContentSecurityPolicy();
		$csp->addAllowedFrameAncestorDomain("'self'");
		$csp->addAllowedScriptDomain("'self'");
		$csp->addAllowedScriptDomain("'unsafe-inline'");
		$csp->addAllowedStyleDomain("'self'");
		$resp->setContentSecurityPolicy($csp);
		return $resp;
	}

	/** "syntax/John.3.json.gz", "anatomy/core.json.gz", "anatomy/names-de.json.gz" */
	private function data(string $name) {
		if (str_starts_with($name, 'syntax/')) {
			$f = $this->packs->open('syntax', substr($name, 7));
			return $f === null
				? new DataResponse(['error' => 'not found'], Http::STATUS_NOT_FOUND)
				: $this->gz($f[0], $f[1]);
		}
		if (!preg_match('#^anatomy/(core|names-[a-z]{2})\.json\.gz$#', $name) || $this->dataRoot === false
			|| !is_file($this->dataRoot . '/' . $name)) {
			return new DataResponse(['error' => 'not found'], Http::STATUS_NOT_FOUND);
		}
		$full = $this->dataRoot . '/' . $name;
		return $this->gz(fopen($full, 'rb'), (int)filesize($full));
	}

	/** @param resource $stream */
	private function gz($stream, int $size) {
		$resp = new StreamResponse($stream);
		$resp->addHeader('Content-Type', 'application/json; charset=utf-8');
		$resp->addHeader('Content-Encoding', 'gzip');
		$resp->addHeader('Content-Length', (string)$size);
		$resp->cacheFor(7 * 86400);
		return $resp;
	}
}
