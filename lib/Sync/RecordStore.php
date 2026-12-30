<?php

declare(strict_types=1);

namespace OCA\Phos\Sync;

/** Storage behind SyncService: database in production, memory in tests. */
interface RecordStore {
	/** The user's personal collection id, created on first use. */
	public function personalCollection(string $uid): string;

	/** @return list<string> collections the user may read */
	public function readableCollections(string $uid): array;

	/** @return list<string> collections the user may write */
	public function writableCollections(string $uid): array;

	/**
	 * Every collection the user can read, with what they may do there.
	 * since = rev when access was granted (0 for own collections).
	 * @return list<array{id:string,name:?string,owner:string,kind:string,perm:string,since:int}>
	 */
	public function collections(string $uid): array;

	/** @return array{id:string,name:?string,owner:string,kind:string}|null */
	public function getCollection(string $id): ?array;

	public function createCollection(string $uid, string $name): string;

	public function renameCollection(string $id, string $name): void;

	/** Removes the collection with its records, history, conflicts and members. */
	public function deleteCollection(string $id): void;

	/** @return list<array{ptype:string,pid:string,perm:string,since:int}> */
	public function members(string $collection): array;

	/** Adds or changes a member; a new member gets a fresh since-rev. */
	public function setMember(string $collection, string $ptype, string $pid, string $perm): void;

	public function removeMember(string $collection, string $ptype, string $pid): void;

	/** Resolves a public share-link token (a 'link'-type member's pid) to its
	 *  collection id, or null when the token is unknown/revoked. */
	public function collectionForToken(string $token): ?string;

	/** The file proxy for "Phos/.records/<type>/…" content files: the uid
	 *  that last wrote a live <type> record of the collection whose payload
	 *  is {"$file": $path, …} — the file is read from that user's storage —
	 *  or null. A record naming a path makes only its writer's own file
	 *  readable, never someone else's (a member used to be able to read the
	 *  owner's private files by naming them). */
	public function recordFileWriter(string $collection, string $type, string $path): ?string;

	public function find(string $collection, string $type, string $key): ?Record;

	/** The version stored with exactly this rev, if history still has it. */
	public function findVersion(string $collection, string $type, string $key, int $rev): ?Record;

	/**
	 * Stores a new version; assigns and returns its rev.
	 * @param int $expectedRev current rev the write is based on (0 = record must not exist)
	 * @throws ConcurrentWriteException when the record's rev is no longer $expectedRev
	 */
	public function write(Record $record, int $expectedRev, string $uid): Record;

	/** Remembers a processed changeId (dedupe of retried pushes). */
	public function logChange(string $uid, string $changeId, string $collection, string $type, string $key, string $status, ?int $conflictId): void;

	/** @return array{collection:string,type:string,key:string,status:string,conflictId:?int}|null */
	public function findChange(string $uid, string $changeId): ?array;

	/** @return list<Record> records with rev > $cursor in these collections, ascending */
	public function changesSince(array $collections, int $cursor, int $limit, ?array $types): array;

	public function addConflict(string $uid, Record $losing): int;

	/** @return list<array{id:int, record:Record, created:int}> */
	public function openConflicts(string $uid): array;

	/** @return array{id:int, record:Record, created:int}|null */
	public function getConflict(string $uid, int $id): ?array;

	public function closeConflict(string $uid, int $id): void;

	/** Highest rev of a purged tombstone (0 = nothing purged). */
	public function gcHorizon(): int;

	/** Highest rev handed out so far (records and grants); no client cursor can be above it. */
	public function head(): int;

	/**
	 * Identity of this data state (16 hex). It stays until the data is replaced by a backup:
	 * then rotateEpoch() gives a new one and every client re-merges (docs/protocol.md §8b).
	 */
	public function epoch(): string;

	/** A new epoch; $restoredHead = the journal head the restored data ends at. */
	public function rotateEpoch(int $restoredHead): string;

	/** The journal head the restored data ended at when the epoch last changed (0 = never). */
	public function restoredHead(): int;
}
