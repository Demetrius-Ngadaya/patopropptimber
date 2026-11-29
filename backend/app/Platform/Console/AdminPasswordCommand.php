<?php

namespace App\Platform\Console;

use App\Platform\Models\Admin;
use App\Platform\Models\AuditLog;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rules\Password;

/**
 * A forgotten Console password, or switching a Console user back on:
 *   php artisan platform:admin:password you@shezoni.com
 */
class AdminPasswordCommand extends Command
{
    protected $signature = 'platform:admin:password {email : The Console user\'s email}';

    protected $description = 'Set a new password for a PatoPro Console user (and switch them back on)';

    public function handle(): int
    {
        $admin = Admin::query()->where('email', mb_strtolower(trim((string) $this->argument('email'))))->first();
        if (! $admin) {
            $this->error('No Console user with that email.');

            return self::FAILURE;
        }

        $password = (string) $this->secret('New password (at least 10 characters, letters and numbers)');
        if ($password !== (string) $this->secret('New password again')) {
            $this->error('The two passwords are not the same.');

            return self::FAILURE;
        }
        $v = Validator::make(['password' => $password], ['password' => ['required', Password::min(10)->letters()->numbers()]]);
        if ($v->fails()) {
            $this->error($v->errors()->first());

            return self::FAILURE;
        }

        $admin->update(['password' => $password, 'is_active' => true, 'login_attempts' => 0, 'login_challenge' => null, 'login_code_hash' => null]);
        $admin->tokens()->delete();
        AuditLog::record(null, 'admin.password', null, ['email' => $admin->email, 'by' => 'server']);
        $this->info("New password set for {$admin->name}. They are signed out everywhere.");

        return self::SUCCESS;
    }
}
