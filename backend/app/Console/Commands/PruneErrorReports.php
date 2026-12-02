<?php

namespace App\Console\Commands;

use App\Models\Core\ErrorReport;
use App\Platform\Support\BusinessManager;
use Illuminate\Console\Command;

/** Keeps the error log small: solved errors go after 30 days, all errors after 90 (by default). */
class PruneErrorReports extends Command
{
    protected $signature = 'mauzo:prune-errors {--days=90 : Remove every error older than this} {--solved-days=30 : Remove solved errors older than this}';

    protected $description = 'Remove old entries from the Software Engineer\'s error log';

    public function handle(): int
    {
        // Platform: the log is central, so only the platform's own run (no business) prunes it.
        if (BusinessManager::platformMode() && business()->onPlatform()) {
            return self::SUCCESS;
        }

        $all = ErrorReport::query()->where('occurred_at', '<', now()->subDays(max(1, (int) $this->option('days'))))->delete();
        $solved = ErrorReport::query()->whereNotNull('resolved_at')->where('resolved_at', '<', now()->subDays(max(1, (int) $this->option('solved-days'))))->delete();
        $this->info("Removed {$all} old and {$solved} solved errors.");

        return self::SUCCESS;
    }
}
