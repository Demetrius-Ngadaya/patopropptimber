<?php

namespace App\Platform\Http\Controllers\Console;

use App\Models\Core\ErrorReport;
use App\Platform\Models\AuditLog;
use App\Platform\Models\Business;
use App\Support\Errors\ErrorReportList;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Errors people met in every business (and on the platform's own pages): who, which
 * business, when, on which screen and doing what. Software Engineers only (the Console).
 */
class ErrorsController extends ConsoleController
{
    private function list(): ErrorReportList
    {
        return new ErrorReportList(allBusinesses: true);
    }

    /** GET platform/console/errors?status=open|solved|all&level=&source=&business_id=&q=&from=&to= */
    public function index(Request $request): JsonResponse
    {
        $page = $this->list()->filtered($request)->paginate($this->perPage($request, 50))->through(fn (ErrorReport $e) => $this->withSlug($e->toListArray()));

        return $this->paginated($page, ['summary' => $this->list()->summary()]);
    }

    public function show(int $error): JsonResponse
    {
        $list = $this->list();
        $detail = $list->detail($list->find($error));
        $detail['same']['recent'] = array_map(fn ($row) => $this->withSlug($row), $detail['same']['recent']);

        return $this->ok($this->withSlug($detail));
    }

    public function resolve(Request $request, int $error): JsonResponse
    {
        $data = $request->validate(['note' => ['nullable', 'string', 'max:500']]);
        $list = $this->list();
        $report = $list->find($error);
        $admin = $this->admin($request);
        $count = $list->resolve($report, 'SHEZONI · '.$admin->name, $data['note'] ?? null);
        AuditLog::record($admin, 'error.resolve', $report->business_id ? Business::query()->find($report->business_id) : null, array_filter([
            'message' => mb_strimwidth((string) $report->message, 0, 120, '…'), 'count' => $count, 'note' => $data['note'] ?? null,
        ]));

        return $this->ok(['solved' => $count], __('Marked as solved.'));
    }

    public function reopen(Request $request, int $error): JsonResponse
    {
        $list = $this->list();
        $report = $list->find($error);
        $list->reopen($report);
        AuditLog::record($this->admin($request), 'error.reopen', $report->business_id ? Business::query()->find($report->business_id) : null, [
            'message' => mb_strimwidth((string) $report->message, 0, 120, '…'),
        ]);

        return $this->ok(null, __('Opened again.'));
    }

    /** The business's address, so the Console can link to it. */
    private function withSlug(array $row): array
    {
        static $slugs = [];
        if ($row['business'] ?? null) {
            $id = $row['business']['id'];
            $slugs[$id] ??= Business::query()->whereKey($id)->value('slug');
            $row['business']['slug'] = $slugs[$id];
        }

        return $row;
    }
}
