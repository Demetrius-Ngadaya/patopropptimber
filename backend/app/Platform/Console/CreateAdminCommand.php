<?php

namespace App\Platform\Console;

use App\Platform\Models\Admin;
use App\Platform\Models\AuditLog;
use App\Platform\Support\BusinessManager;
use App\Services\Core\SmsService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rules\Password;

/**
 * A PatoPro Console sign-in for a SHEZONI staff member (the first one is an owner):
 *   php artisan platform:admin:create --name="Demetrius Ngadaya" --email=you@shezoni.com --phone=0712345678
 * The password is asked for and never shown.
 */
class CreateAdminCommand extends Command
{
    protected $signature = 'platform:admin:create {--name= : Full name} {--email= : Email used to sign in} {--phone= : Phone for the sign-in code} {--role=owner : owner or staff}';

    protected $description = 'Add a PatoPro Console user (SHEZONI staff)';

    public function handle(): int
    {
        if (! BusinessManager::platformMode()) {
            $this->error('Not in platform mode.');

            return self::FAILURE;
        }

        $name = $this->option('name') ?: $this->ask('Full name');
        $email = mb_strtolower(trim((string) ($this->option('email') ?: $this->ask('Email (used to sign in)'))));
        $phone = $this->option('phone') ?: $this->ask('Phone for the sign-in code (optional)', '');
        $role = in_array($this->option('role'), Admin::ROLES, true) ? $this->option('role') : 'owner';

        if (Admin::query()->where('email', $email)->exists()) {
            $this->error("$email already has a Console sign-in. Use platform:admin:password to set a new password.");

            return self::FAILURE;
        }
        $normalized = $phone ? SmsService::normalizePhone((string) $phone) : null;
        if ($phone && ! $normalized) {
            $this->error('That phone number is not valid.');

            return self::FAILURE;
        }

        $password = $this->askPassword();
        if ($password === null) {
            return self::FAILURE;
        }

        $v = Validator::make(['name' => $name, 'email' => $email], ['name' => ['required', 'max:120'], 'email' => ['required', 'email', 'max:160']]);
        if ($v->fails()) {
            $this->error($v->errors()->first());

            return self::FAILURE;
        }

        $admin = Admin::query()->create(['name' => $name, 'email' => $email, 'phone' => $normalized, 'role' => $role, 'password' => $password, 'is_active' => true]);
        AuditLog::record(null, 'admin.create', null, ['email' => $email, 'role' => $role, 'by' => 'server']);

        $this->info("{$admin->name} ($role) can sign in at ".config('patopro.platform.url').'/console');
        if (! $normalized) {
            $this->warn('No phone: the sign-in code will go by email only.');
        }

        return self::SUCCESS;
    }

    private function askPassword(): ?string
    {
        $password = (string) $this->secret('Password (at least 10 characters, letters and numbers)');
        if ($password !== (string) $this->secret('Password again')) {
            $this->error('The two passwords are not the same.');

            return null;
        }
        $v = Validator::make(['password' => $password], ['password' => ['required', Password::min(10)->letters()->numbers()]]);
        if ($v->fails()) {
            $this->error($v->errors()->first());

            return null;
        }

        return $password;
    }
}
