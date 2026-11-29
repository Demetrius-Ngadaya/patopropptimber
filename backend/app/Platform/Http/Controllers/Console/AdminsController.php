<?php

namespace App\Platform\Http\Controllers\Console;

use App\Exceptions\BusinessException;
use App\Platform\Models\Admin;
use App\Platform\Models\AuditLog;
use App\Services\Core\SmsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

/** SHEZONI staff who may use the Console (owners only). */
class AdminsController extends ConsoleController
{
    /** GET platform/console/admins */
    public function index(): JsonResponse
    {
        return $this->ok(Admin::query()->orderBy('name')->get()->map->toConsoleArray());
    }

    /** POST platform/console/admins */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:160', Rule::unique(Admin::class, 'email')],
            'phone' => ['nullable', 'string', 'max:20'],
            'role' => ['required', Rule::in(Admin::ROLES)],
            'password' => ['required', Password::min(10)->letters()->numbers()],
        ]);
        $data['email'] = mb_strtolower($data['email']);
        $data['phone'] = $this->phone($data['phone'] ?? null);
        $admin = Admin::query()->create($data + ['is_active' => true]);
        AuditLog::record($this->admin($request), 'admin.create', null, ['email' => $admin->email, 'role' => $admin->role]);

        return $this->created($admin->toConsoleArray(), __(':name can now sign in to the Console.', ['name' => $admin->name]));
    }

    /** PATCH platform/console/admins/{admin} */
    public function update(Request $request, Admin $admin): JsonResponse
    {
        $data = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'phone' => ['sometimes', 'nullable', 'string', 'max:20'],
            'role' => ['sometimes', 'required', Rule::in(Admin::ROLES)],
            'is_active' => ['sometimes', 'required', 'boolean'],
            'password' => ['sometimes', 'nullable', Password::min(10)->letters()->numbers()],
        ]);
        $me = $this->admin($request);
        if ($admin->is($me) && ((array_key_exists('is_active', $data) && ! $data['is_active']) || (($data['role'] ?? 'owner') !== 'owner'))) {
            throw new BusinessException(__('You cannot switch off or lower your own access.'), 'SELF', 422);
        }
        $losesOwner = $admin->isOwner() && ((($data['role'] ?? 'owner') !== 'owner') || (array_key_exists('is_active', $data) && ! $data['is_active']));
        if ($losesOwner && Admin::query()->where('role', 'owner')->where('is_active', true)->count() <= 1) {
            throw new BusinessException(__('The Console needs at least one active owner.'), 'LAST_OWNER', 422);
        }
        if (array_key_exists('phone', $data)) {
            $data['phone'] = $this->phone($data['phone']);
        }
        if (empty($data['password'])) {
            unset($data['password']);
        }

        $admin->update($data);
        if (isset($data['password']) || (array_key_exists('is_active', $data) && ! $data['is_active'])) {
            $admin->tokens()->delete(); // signed out everywhere
        }
        AuditLog::record($me, 'admin.update', null, ['email' => $admin->email, 'changed' => array_keys($data)]);

        return $this->ok($admin->toConsoleArray(), __('Saved.'));
    }

    private function phone(?string $phone): ?string
    {
        if (! $phone) {
            return null;
        }

        return SmsService::normalizePhone($phone) ?: throw new BusinessException(__('Enter a valid phone number.'), 'BAD_PHONE', 422);
    }
}
