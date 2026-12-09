<?php

declare(strict_types=1);

namespace OCA\Phos\Command;

use OCA\Phos\Service\DataPackService;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputArgument;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Console\Output\OutputInterface;

/**
 * occ phos:data [status|install|remove] [pack] [--file=phos-data-syntax-1.tar]
 * The same as the download prompt in the web, for servers without internet access or with a
 * small upload limit: install --file takes a pack copied onto the server.
 */
class DataPack extends Command {
	public function __construct(private DataPackService $packs) {
		parent::__construct();
	}

	protected function configure(): void {
		$this->setName('phos:data')
			->setDescription('Data packs of Phos (sentence analysis data): status, install, remove')
			->addArgument('action', InputArgument::OPTIONAL, 'status, install or remove', 'status')
			->addArgument('pack', InputArgument::OPTIONAL, 'pack id', 'syntax')
			->addOption('file', 'f', InputOption::VALUE_REQUIRED, 'install from this file instead of downloading');
	}

	protected function execute(InputInterface $input, OutputInterface $output): int {
		$pack = (string)$input->getArgument('pack');
		try {
			switch ($input->getArgument('action')) {
				case 'status':
					foreach ($this->packs->status() as $p) {
						$output->writeln(sprintf('%s v%d: %s (%.1f MB, %s)', $p['id'], $p['version'], $p['state'], $p['size'] / 1048576, $p['source']));
					}
					$output->writeln('download: ' . $this->packs->url($pack));
					return 0;
				case 'install':
					$file = $input->getOption('file');
					$r = $file ? $this->packs->install($pack, (string)$file) : $this->packs->download($pack);
					$output->writeln("$pack: {$r['files']} files installed");
					return 0;
				case 'remove':
					$this->packs->remove($pack);
					$output->writeln("$pack: removed");
					return 0;
			}
		} catch (\Throwable $e) {
			$output->writeln('<error>' . $e->getMessage() . '</error>');
			return 1;
		}
		$output->writeln('<error>unknown action</error>');
		return 1;
	}
}
