<?php

namespace App\Platform\Admin;

use App\Exceptions\BusinessException;
use App\Models\Core\PersonalAccessToken;
use App\Models\Core\Role;
use App\Models\Core\User;
use App\Platform\Models\Admin;
use App\Platform\Models\AuditLog;
use App\Platform\Models\Business;
use App\Platform\Support\BusinessManager;
use Illuminate\Support\Str;

/**
 * SHEZONI staff opening a business from the PatoPro Console, to see what its people
 * see. They come in as a hidden "Software Engineer" user of that business: hidden from
 * its user list, its activity log, audit trail and sign-in history (the business's
 * own rules for that role). The visit and every change made are recorded in the
 * Console's activity log instead.
 *
 * Token name: console:<admin id>:<view|fix>, valid for a few hours.
 */
class EnterBusiness
{
    public const PREFIX = 'console:';

    public const HOURS = 2;

    public function __construct(private readonly BusinessManager $manager) {}

    /** @return array{token: string, expires_at: string, slug: string, url: string} */
    public function enter(Admin $admin, Business $business, string $mode, string $reason, string $ip, ?string $agent): array
    {
        if ($business->status !== 'ready') {
            throw new BusinessException(__('This business is not set up yet, so there is nothing to open.'), 'NOT_READY', 422);
        }
        $mode = $mode === 'fix' ? 'fix' : 'view';

        $token = $this->manager->run($business, function () use ($admin, $mode, $ip, $agent) {
            $role = Role::query()->where('slug', Role::DEVELOPER_SLUG)->first();
            if (! $role) {
                throw new BusinessException(__('This business has no Software Engineer role. Run php artisan platform:run db:seed --class=RoleSeeder on the server.'), 'NO_DEVELOPER_ROLE', 422);
            }

            // One hidden user per Console user, made without events so the business's audit trail stays clean.
            $user = User::withoutEvents(function () use ($admin, $role) {
                $user = User::withTrashed()->firstOrNew(['username' => 'shezoni-console-'.$admin->id]);
                $user->forceFill([
                    'type' => User::TYPE_STAFF,
                    'name' => 'SHEZONI · '.$admin->name,
                    'role_id' => $role->id,
                    'all_branches' => true,
                    'is_active' => true,
                    'must_change_password' => false,
                    'deleted_at' => null,
                ]);
                if (! $user->exists) {
                    $user->password = Str::random(64); // never used: the Console opens it with a token
                }
                $user->save();

                return $user;
            });

            $new = $user->createToken(self::PREFIX.$admin->id.':'.$mode, ['*'], now()->addHours(self::HOURS));
            $new->accessToken->forceFill([
                'ip_address' => $ip,
                'user_agent' => Str::limit((string) $agent, 495, ''),
                'last_activity_at' => now(),
            ])->saveQuietly();
            // Old Console visits of this user are cleared away.
            PersonalAccessToken::query()->where('tokenable_type', $user->getMorphClass())->where('tokenable_id', $user->id)
                ->where('expires_at', '<', now())->delete();

            return $new;
        });

        AuditLog::record($admin, 'business.enter', $business, ['mode' => $mode, 'reason' => $reason]);

        return [
            'token' => $token->plainTextToken,
            'expires_at' => $token->accessToken->expires_at->toIso8601String(),
            'slug' => $business->slug,
            'url' => '/'.$business->slug.'/admin',
        ];
    }

    /** @return array{admin_id: int, mode: string}|null when the request comes from a Console visit */
    public static function visit(?PersonalAccessToken $token): ?array
    {
        if (! $token || ! str_starts_with((string) $token->name, self::PREFIX)) {
            return null;
        }
        [, $adminId, $mode] = array_pad(explode(':', (string) $token->name, 3), 3, 'view');

        return ['admin_id' => (int) $adminId, 'mode' => $mode === 'fix' ? 'fix' : 'view'];
    }
}
