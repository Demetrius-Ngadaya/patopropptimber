<?php

namespace App\Http\Controllers\Api\V1\Core;

use App\Http\Controllers\Controller;
use App\Models\Core\ErrorReport;
use App\Support\Errors\ErrorRecorder;
use App\Support\Errors\ErrorReportList;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * POST errors/report: the website and the phone app tell the server about errors that
 * happened on the screen (anyone, signed in or not; rate limited).
 *
 * admin/system/errors: the Software Engineer reads this business's error log
 * (System → Errors). On the platform the Console shows every business.
 */
class ErrorReportController extends Controller
{
    public function report(Request $request): JsonResponse
    {
        $data = $request->validate([
            'kind' => ['nullable', 'in:crash,request,promise'],
            'name' => ['nullable', 'string', 'max:190'],
            'message' => ['required', 'string', 'max:2000'],
            'stack' => ['nullable', 'string', 'max:20000'],
            'page' => ['nullable', 'string', 'max:500'],
            'url' => ['nullable', 'string', 'max:500'],
            'action' => ['nullable', 'string', 'max:255'],
            'method' => ['nullable', 'string', 'max:8'],
            'path' => ['nullable', 'string', 'max:500'],
            'status' => ['nullable', 'integer', 'between:0,599'],
            'app_version' => ['nullable', 'string', 'max:40'],
            'platform' => ['nullable', 'string', 'max:20'],
            'breadcrumbs' => ['nullable', 'array', 'max:20'],
            'breadcrumbs.*' => ['string', 'max:200'],
            'device' => ['nullable', 'array', 'max:10'],
            'device.*' => ['nullable', 'string', 'max:120'],
        ]);
        ErrorRecorder::client($data, $request);

        return response()->json(['success' => true], 202);
    }

    private function list(): ErrorReportList
    {
        return new ErrorReportList(business()->id());
    }

    public function index(Request $request): JsonResponse
    {
        $page = $this->list()->filtered($request)->paginate($this->perPage($request, 50))->through(fn (ErrorReport $e) => $e->toListArray());

        return $this->paginated($page, ['summary' => $this->list()->summary()]);
    }

    public function show(int $id): JsonResponse
    {
        $list = $this->list();

        return $this->ok($list->detail($list->find($id)));
    }

    public function resolve(Request $request, int $id): JsonResponse
    {
        $data = $request->validate(['note' => ['nullable', 'string', 'max:500']]);
        $list = $this->list();
        $count = $list->resolve($list->find($id), (string) $request->user()->name, $data['note'] ?? null);

        return $this->ok(['solved' => $count], __('Marked as solved.'));
    }

    public function reopen(int $id): JsonResponse
    {
        $list = $this->list();
        $list->reopen($list->find($id));

        return $this->ok(null, __('Opened again.'));
    }
}
