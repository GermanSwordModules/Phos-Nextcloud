<?php

declare(strict_types=1);

namespace OCA\Phos\Command;

use OCA\Phos\Sync\RecordStore;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Output\OutputInterface;

/**
 * occ phos:restored — run once after the database (and data folder) came back from a backup.
 * Gives the data a new epoch: every Phos device then merges its own data into the restored
 * state again, so nothing written after the backup gets lost (docs/protocol.md §8b).
 * Devices also notice a restore by themselves while their cursor is above the server's
 * journal; the command covers the case where new writes have already passed it.
 */
class Restored extends Command {
	public function __construct(private RecordStore $store) {
		parent::__construct();
	}

	protected function configure(): void {
		$this->setName('phos:restored')
			->setDescription('Tell Phos devices that the server data was restored from a backup (they re-merge)');
	}

	protected function execute(InputInterface $input, OutputInterface $output): int {
		$old = $this->store->epoch();
		$head = $this->store->head();
		$new = $this->store->rotateEpoch($head);
		$output->writeln("data epoch $old → $new, restored journal ends at rev $head");
		$output->writeln('Phos devices merge their data into the restored state at their next sync.');
		return 0;
	}
}
