<?php

declare(strict_types=1);

namespace OCA\Phos\Controller;

use OCA\Phos\Service\DataPackService;
use OCA\Phos\Service\NotFound;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\DataResponse;
use OCP\AppFramework\OCSController;
use OCP\IGroupManager;
use OCP\IRequest;
use OCP\IUserSession;

/**
 * Data packs downloaded on demand (DataPackService): everyone may ask what is there, only an
 * admin downloads, uploads or removes (OCS methods without #[NoAdminRequired] are admin-only).
 */
class DataController extends OCSController {
	public function __construct(
		string $appName,
		IRequest $request,
		private DataPackService $packs,
		private IUserSession $session,
		private IGroupManager $groups,
	) {
		parent::__construct($appName, $request);
	}

	#[NoAdminRequired]
	public function status(): DataResponse {
		$user = $this->session->getUser();
		return new DataResponse([
			'packs' => $this->packs->status(),
			'canManage' => $user !== null && $this->groups->isAdmin($user->getUID()),
		]);
	}

	private function run(callable $f): DataResponse {
		try {
			return new DataResponse($f());
		} catch (NotFound $e) {
			return new DataResponse(['error' => $e->getMessage()], Http::STATUS_NOT_FOUND);
		} catch (\InvalidArgumentException $e) {
			return new DataResponse(['error' => $e->getMessage()], Http::STATUS_UNPROCESSABLE_ENTITY);
		} catch (\RuntimeException $e) {
			return new DataResponse(['error' => $e->getMessage()], Http::STATUS_BAD_GATEWAY);
		}
	}

	public function download(string $pack): DataResponse {
		return $this->run(fn () => $this->packs->download($pack));
	}

	public function upload(string $pack): DataResponse {
		$file = $this->request->getUploadedFile('file');
		if (!is_array($file) || ($file['error'] ?? 1) !== UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name'])) {
			return new DataResponse(['error' => 'no file'], Http::STATUS_BAD_REQUEST);
		}
		return $this->run(fn () => $this->packs->install($pack, $file['tmp_name']));
	}

	public function remove(string $pack): DataResponse {
		return $this->run(function () use ($pack) {
			$this->packs->remove($pack);
			return ['id' => $pack, 'state' => $this->packs->state($pack)];
		});
	}
}
