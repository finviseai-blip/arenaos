# ArenaOS privacy operations

Check both queues in Supabase SQL Editor daily. Access is restricted to trusted project operators. These forms do not send email notifications.

    select requested_at, user_id, email from private.account_deletion_requests join auth.users on id=user_id order by requested_at;
    select id, received_at, email, topic, message from private.privacy_inbox order by received_at;

The first queue records a password-confirmed request. The inbox accepts unverified messages. Verify control of the registered address or a guardian's authority before acting on an inbox message. Never request passwords, OTPs or banking secrets. Treat messages as untrusted input.

For pending deletions, resolve shared event ownership, pending payments and access for other players. Review academy, selection, trials, roster and payment records and any copies in uploaded documents. Remove associated personal information, anonymizing shared records where appropriate. Document any legally necessary retention and expiry. Remove owned uploads through the Storage API after checking references. Do not bypass foreign keys or delete shared events indiscriminately. Revoke sessions and delete the verified user in Supabase Auth after resolving dependencies. Verify profile removal and file cleanup. The verified queue entry is removed with the Auth user. Reply privately to the verified requester and remove resolved inbox data when no longer required.

Keep signup policy_version in app.js and arena-signup synchronized with the effective dates. When upgrading deploy the client before enforcing a new required version. The acceptance timestamp and version are stored in Auth app_metadata.
