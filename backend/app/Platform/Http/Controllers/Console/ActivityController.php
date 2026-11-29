<?php

namespace App\Platform\Http\Controllers\Console;

use App\Platform\Models\AuditLog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Who did what in the Console. */
class ActivityController extends ConsoleController
{
    /** GET platform/console/activity?action=&admin_id= */
    public function index(Request $request): JsonResponse
    {
        $query = AuditLog::query()->with(['admin', 'business']);
        if ($action = $request->query('action')) {
            $query->where('action', 'like', str_replace(['%', '_'], ['\%', '\_'], $action).'%');
        }
        if ($id = $request->integer('admin_id')) {
            $query->where('admin_id', $id);
        }

        return $this->paginated($query->latest('id')->paginate($this->perPage($request, 50))->through(fn (AuditLog $a) => $a->toConsoleArray()));
    }
}
