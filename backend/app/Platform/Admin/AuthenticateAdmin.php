<?php

namespace App\Platform\Admin;

use App\Exceptions\BusinessException;
use App\Platform\Models\AdminToken;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * The PatoPro Console's own sign-in (not a business user's): a bearer token from
 * platform_admin_tokens. "owner" as a parameter limits a route to owners.
 */
class AuthenticateAdmin
{
    public function handle(Request $request, Closure $next, ?string $role = null): Response
    {
        $plain = (string) $request->bearerToken();
        $token = $plain !== '' ? AdminToken::query()->with('admin')->where('token_hash', AdminToken::hash($plain))->first() : null;

        if (! $token || $token->expires_at->isPast() || ! $token->admin || ! $token->admin->is_active) {
            throw new BusinessException(__('Your session has ended. Please sign in again.'), 'UNAUTHENTICATED', 401);
        }
        if ($role === 'owner' && ! $token->admin->isOwner()) {
            throw new BusinessException(__('Only a Console owner can do this.'), 'OWNER_ONLY', 403);
        }

        if (! $token->last_used_at || $token->last_used_at->lt(now()->subMinute())) {
            $token->forceFill(['last_used_at' => now()])->saveQuietly();
        }
        $request->attributes->set('console_admin', $token->admin);
        $request->attributes->set('console_token', $token);

        return $next($request);
    }
}
