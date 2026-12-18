-- Anticheat audit 2026-12-18 (docs/security/ANTICHEAT_2026-12-18.md): two more suspicious-activity signals for moderators,
-- machine_cadence (commands at machine-exact intervals) and marathon (an account active almost round the clock). Flags only: the
-- server never acts on them (docs/server/SUSPICIOUS_ACTIVITY.md).
-- Additive: the signal check is widened; no row is read or changed.
alter table game.suspicious_activity drop constraint if exists suspicious_activity_signal_check;
alter table game.suspicious_activity add constraint suspicious_activity_signal_check
  check (signal in ('gold_gain', 'item_gain', 'skill_gain', 'trade_churn', 'input_flood', 'action_flood', 'signin_failed', 'gm_signin_failed',
                    'accounts_per_ip', 'machine_cadence', 'marathon'));
