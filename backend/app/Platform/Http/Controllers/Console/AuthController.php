<?php

namespace App\Platform\Http\Controllers\Console;

use App\Exceptions\BusinessException;
use App\Platform\Admin\ConsoleAuth;
use App\Platform\Models\AuditLog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules\Password;

/** Signing in to and out of the PatoPro Console. */
class AuthController extends ConsoleController
{
    public function __construct(private readonly ConsoleAuth $auth) {}

    /** POST platform/console/login {email, password} */
    public function login(Request $request): JsonResponse
    {
        $data = $request->validate(['email' => ['required', 'email', 'max:160'], 'password' => ['required', 'string', 'max:200']]);
        $result = $this->auth->attempt($data['email'], $data['password'], (string) $request->ip(), $request->userAgent());

        $message = ! $result['two_step'] ? __('Welcome back.') : match (true) {
            in_array('sms', $result['sent_via'], true) && in_array('email', $result['sent_via'], true) => __('We sent a sign-in code by SMS and email.'),
            in_array('email', $result['sent_via'], true) => __('We sent a sign-in code by email.'),
            in_array('sms', $result['sent_via'], true) => __('We sent a sign-in code by SMS.'),
            default => __('Test server: the code is shown below.'),
        };

        return $this->ok($result, $message);
    }

    /** POST platform/console/login/verify {ticket, code} */
    public function verify(Request $request): JsonResponse
    {
        $data = $request->validate(['ticket' => ['required', 'string', 'max:100'], 'code' => ['required', 'string', 'max:10']]);

        return $this->ok($this->auth->verify($data['ticket'], $data['code'], (string) $request->ip(), $request->userAgent()), __('Welcome back.'));
    }

    /** GET platform/console/me */
    public function me(Request $request): JsonResponse
    {
        $token = $request->attributes->get('console_token');

        return $this->ok([
            'admin' => $this->admin($request)->toConsoleArray(),
            'expires_at' => $token->expires_at->toIso8601String(),
        ]);
    }

    /** POST platform/console/logout */
    public function logout(Request $request): JsonResponse
    {
        $this->auth->logout($request->attributes->get('console_token'));

        return $this->ok(null, __('You have signed out.'));
    }

    /** PUT platform/console/me/password {current_password, password, password_confirmation} */
    public function password(Request $request): JsonResponse
    {
        $data = $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'confirmed', Password::min(10)->letters()->numbers()],
        ]);
        $admin = $this->admin($request);
        if (! Hash::check($data['current_password'], $admin->password)) {
            throw new BusinessException(__('The current password is wrong.'), 'WRONG_PASSWORD', 422);
        }
        $admin->update(['password' => $data['password']]);
        // Other sign-ins end; this one stays.
        $admin->tokens()->whereKeyNot($request->attributes->get('console_token')->id)->delete();
        AuditLog::record($admin, 'admin.password');

        return $this->ok(null, __('Password changed. Your other sign-ins have ended.'));
    }
}
