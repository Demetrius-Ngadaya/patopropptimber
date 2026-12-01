<?php

namespace App\Platform\Http\Middleware;

use App\Exceptions\BusinessException;
use App\Platform\Admin\EnterBusiness;
use App\Platform\Models\Admin;
use App\Platform\Models\AuditLog;
use App\Platform\Support\BusinessManager;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/**
 * Requests from SHEZONI staff who opened a business in the PatoPro Console:
 *  - "view" visits cannot change anything;
 *  - they never count as website visits of the business;
 *  - every change (and export) is written to the Console's activity log.
 */
class ConsoleVisit
{
    private const READS = ['GET', 'HEAD', 'OPTIONS'];

    /** Allowed in a view-only visit: leaving, and nothing else that writes. */
    private const VIEW_ALLOWED = ['api/v1/auth/logout'];

    public function handle(Request $request, Closure $next): Response
    {
        if (! BusinessManager::platformMode() || ! $request->bearerToken() || ! business()->record()) {
            return $next($request);
        }
        $user = $request->user('sanctum');
        $visit = $user ? EnterBusiness::visit($user->currentAccessToken()) : null;
        if (! $visit) {
            return $next($request);
        }

        $write = ! in_array($request->method(), self::READS, true);
        if ($request->is('api/v1/public/visits')) {
            return response()->json(['success' => true, 'data' => null]); // not a visitor of the business
        }
        if ($write && $visit['mode'] === 'view' && ! $request->is(...self::VIEW_ALLOWED)) {
            throw new BusinessException(__('You opened this business from the PatoPro Console in view-only mode, so nothing can be changed.'), 'CONSOLE_VIEW_ONLY', 403);
        }

        $response = $next($request);

        $export = $request->has('export') || Str::contains($request->path(), ['export', 'download']);
        if ($write || $export) {
            try {
                AuditLog::record(Admin::query()->find($visit['admin_id']), 'business.inside', business()->record(), [
                    'method' => $request->method(),
                    'path' => Str::after($request->path(), 'api/v1/'),
                    'action' => $request->route()?->getName(),
                    'status' => $response->getStatusCode(),
                    'mode' => $visit['mode'],
                ]);
            } catch (Throwable) {
                // never break the request for the log
            }
        }

        return $response;
    }
}
