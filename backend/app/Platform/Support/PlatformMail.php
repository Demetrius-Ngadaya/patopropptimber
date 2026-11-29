<?php

namespace App\Platform\Support;

use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Throwable;

/**
 * Email from SHEZONI itself (sign-up codes, welcome, subscription reminders),
 * through the platform's mail settings in .env (MAIL_*). Used next to SMS, and
 * instead of it when the SMS service is down.
 */
class PlatformMail
{
    /** On the live server a "log" mailer sends nothing: treat email as off. */
    public function enabled(): bool
    {
        $mailer = (string) config('mail.default');

        return $mailer !== '' && ! (app()->isProduction() && $mailer === 'log');
    }

    public function send(?string $to, string $subject, string $text): bool
    {
        $to = trim((string) $to);
        if ($to === '' || ! filter_var($to, FILTER_VALIDATE_EMAIL) || ! $this->enabled()) {
            if ($to !== '') {
                Log::info('Platform email not sent: '.self::mask($to));
            }

            return false;
        }

        try {
            Mail::raw($text, fn ($m) => $m->to($to)->subject($subject));

            return true;
        } catch (Throwable $e) {
            Log::warning('Platform email failed: '.mb_substr($e->getMessage(), 0, 300));

            return false;
        }
    }

    /** "juma@example.com" → "ju***@example.com" */
    public static function mask(?string $email): ?string
    {
        if (! $email || ! str_contains($email, '@')) {
            return null;
        }
        [$name, $domain] = explode('@', $email, 2);

        return mb_substr($name, 0, 2).'***@'.$domain;
    }
}
