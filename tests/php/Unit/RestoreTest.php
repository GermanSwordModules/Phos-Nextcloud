<?php

declare(strict_types=1);

namespace OCA\Phos\Tests\Unit;

use OCA\Phos\Sync\Clock;
use OCA\Phos\Sync\MemoryRecordStore;
use OCA\Phos\Sync\SyncService;
use OCA\Phos\Sync\TypeRegistry;
use PHPUnit\Framework\TestCase;

/** A server restored from a backup is noticed by its clients (docs/protocol.md §8b). */
final class RestoreTest extends TestCase {
	private MemoryRecordStore $store;
	private SyncService $svc;

	protected function setUp(): void {
		$this->store = new MemoryRecordStore();
		$this->svc = new SyncService($this->store, new TypeRegistry(), new Clock());
	}

	private function write(string $key): void {
		$p = new \stdClass();
		$p->title = $key;
		$r = $this->svc->push('alice', '0123456789abcdef', [['changeId' => 'c-' . $key, 'collection' => null,
			'type' => 'note', 'key' => $key, 'op' => 'upsert', 'hlc' => '1791200000000-0000-0123456789abcdef',
			'baseRev' => 0, 'payload' => $p]]);
		$this->assertSame('accepted', $r[0]['status']);
	}

	public function testOldClientsAreNeverAsked(): void {
		$this->write('a');
		$this->assertNull($this->svc->restoredFor(null, 999));
	}

	public function testInStepClientGoesOn(): void {
		$this->write('a');
		$this->write('b');
		$e = $this->svc->epoch();
		$this->assertNull($this->svc->restoredFor($e, 2));
		$this->assertNull($this->svc->restoredFor('', 2));
		$this->assertSame($e, $this->svc->epoch());
	}

	public function testCursorAboveHeadRotatesOnce(): void {
		$this->write('a');
		$e0 = $this->svc->epoch();
		$backup = unserialize(serialize($this->store));
		$this->write('b');
		$this->write('c');                       // the client saw rev 3
		// restore: the backup's journal (head 1) and the backup's epoch
		$this->store = $backup;
		$this->svc = new SyncService($this->store, new TypeRegistry(), new Clock());
		$this->assertSame($e0, $this->svc->epoch());
		$r = $this->svc->restoredFor($e0, 3);
		$this->assertNotNull($r);
		$e1 = $r['epoch'];
		$this->assertNotSame($e0, $e1);
		$this->assertSame(1, $r['head']);
		// a second device, still on the old epoch, is told the new one without another rotation
		$this->assertSame(['epoch' => $e1, 'head' => 1], $this->svc->restoredFor($e0, 1));
		$this->assertSame($e1, $this->svc->epoch());
		// the first device has re-merged: in step again
		$this->assertNull($this->svc->restoredFor($e1, 1));
	}

	public function testManualRotationReachesEveryClient(): void {
		$this->write('a');
		$e0 = $this->svc->epoch();
		$e1 = $this->store->rotateEpoch($this->store->head());        // occ phos:restored
		$this->assertSame(['epoch' => $e1, 'head' => 1], $this->svc->restoredFor($e0, 1));
	}
}
