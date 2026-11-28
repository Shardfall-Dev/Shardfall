-- Game Master v1 (v0.56). A session becomes a GM session after its signed-in account enters the GM password, which the server
-- checks against GM_PASSWORD_HASH (a salted scrypt hash held as a host secret; never stored in the database or the repository).
-- gm_at: when this session was elevated; null = not a GM. Elevation expires after GM_SESSION_MINUTES and ends with the session.
alter table game.sessions add column if not exists gm_at timestamptz;
