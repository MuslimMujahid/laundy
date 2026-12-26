# Encrypted backup and tested restore

Status: Approved on 26 December 2026 under the standing agreement to recommended answers, with the recommended answer to every open question  
Owner: Operations and shop owner (roles proposed in the [implementation plan](../docs/IMPLEMENTATION_PLAN.md))  
Context: Check G2 of the [implementation plan](../docs/IMPLEMENTATION_PLAN.md), first half. Requirements: [REC-01, SEC-01](../docs/PRD.md) and [architecture §5](../ARCHITECTURE.md). Opening a shop again with restored records is a separate feature, [013 Recovery after a restore](013_recovery_after_restore.md). Until that one is built, a restored database is only for checking.

Names of commands, options and files below are **proposed**.

## Goal and scope

- User and job: Whoever runs Laundy wants to be sure that the records survive the loss of the database, and that nobody can read them from a stolen backup.
- Observable outcome: One command writes an encrypted backup. Another one restores it into a new database, proves that nothing in it differs from the moment of the backup, and says which period is missing.
- In scope:
  - Both commands, run from the repository against any PostgreSQL that Laundy uses.
  - A comparison of every record, and counts and totals for each shop.
  - Instructions for keys, a daily schedule, storage and a regular rehearsal.
- Out of scope:
  - Choosing where backups are stored, for how long, and who looks after them. That may cost money and is still open in [PRD §11](../docs/PRD.md).
  - Opening a shop with restored records (013).
  - Records that only exist on a phone. There are no phones yet.
  - Continuous archiving, which could restore to any minute.

## Data model

Nothing in the database changes.

| Field or state | Type and allowed values                                                                                  | Default, owner, and lifetime                                                   |
| -------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Backup file    | `laundy-<UTC time>.backup.gpg`: one encrypted file with a summary, followed by PostgreSQL's own dump     | Written by the backup command. Laundy never changes or deletes one             |
| Summary        | The time of the snapshot, a count and a fingerprint of every table, and counts and totals for every shop | From the same snapshot as the dump. Only inside the encrypted file             |
| Public key     | A GnuPG public key file                                                                                  | Made by the operator. The server only has this half, so it can't read a backup |
| Private key    | The other half                                                                                           | Kept by the operator away from the server and the backups                      |

Left out of every backup: sessions, the old session marks, and password links. Restoring them would let people in again who had signed out or lost their access.

`BACKEND_AUTH_SECRET` isn't in a backup either. Authenticator secrets are encrypted with it. After a restore with another secret, everyone needs two-step sign-in reset.

## Invariants

- The records are never written to a disk unencrypted by these commands.
- A backup is from one moment. No change is half in it.
- A restore only writes to a database that it created itself. It never overwrites, merges into or deletes another one.
- A restore only succeeds if every table is the same as in the backup. Otherwise the new database is removed again.
- A failed or interrupted backup never looks like a finished one.
- Making a backup doesn't stop anyone from working, and changes nothing.
- No password, key, name, phone number or note is printed.

## Edge cases and open decisions

| Starting condition or event                                             | Expected behavior                                                                                                                                                              | Decision owner if unresolved                      |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| How often?                                                              | Daily, after closing. The commands work at any time                                                                                                                            | Proposed in REC-01. Acceptable loss is still open |
| Where, how long, and who?                                               | Not decided here. Real customer data waits for it                                                                                                                              | Operations and shop owner                         |
| Which encryption?                                                       | GnuPG with a public key. It is an established tool, and a server that is broken into doesn't give away older backups                                                           | Settled at approval                               |
| Someone who can write to the storage puts a forged backup there         | The public key isn't secret, so encryption doesn't prove who made a file. The command prints a SHA-256 checksum to keep somewhere else, and the instructions say to compare it | Settled at approval                               |
| Staff save something while the backup runs                              | It is either completely in the backup or not at all                                                                                                                            | Settled at approval                               |
| The disk is full, the connection drops or the key is unreadable         | The command fails with a reason and an exit code other than 0, and leaves no finished file                                                                                     | Settled at approval                               |
| The file is damaged, cut off or for another key                         | The restore fails with a reason and leaves no database                                                                                                                         | Settled at approval                               |
| Someone stops the command, or the connection to it drops                | It stops the programs that it started, removes what it had made, and ends with an exit code other than 0. If a new database can't be removed, it says so and names it          | Settled at approval                               |
| A migration runs at the same time                                       | The backup gives up after waiting 10 seconds. Otherwise everyone at the shop would wait behind both                                                                            | Settled at approval                               |
| The database is from an older version, such as right before a migration | The backup works. Only the counts for each shop may be missing                                                                                                                 | Settled at approval                               |
| The new server sorts text differently                                   | The records are the same, and the command says that names may be sorted differently                                                                                            | Settled at approval                               |
| The target database exists                                              | Refused before anything happens, even if it is empty                                                                                                                           | Settled at approval                               |
| PostgreSQL's tools are missing or in another version than the server    | The commands use Docker with the PostgreSQL image of the server's version. Without Docker they fail and say what is missing                                                    | Settled at approval                               |
| The backup is from an older version of Laundy                           | It is restored and compared as it was. The command then says that migrations are missing                                                                                       | Settled at approval                               |
| Regular rehearsal                                                       | `--check` restores, compares, reports and removes the new database again                                                                                                       | Settled at approval. Monthly is proposed          |

## Acceptance tests

Checks:

- **Commands:** `apps/backend/test/backup.e2e-spec.ts`, against a real PostgreSQL and a key made for the test
- **By hand:** the commands themselves on the trial data

| ID  | Given                                                                   | When                                       | Then                                                                                                  | Verification      |
| --- | ----------------------------------------------------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------- | ----------------- |
| A1  | Shops with paid, collected, cancelled, corrected and held tickets       | A backup is made and restored              | Every table except the left-out ones is identical, and the report shows each shop's counts and totals | Commands, By hand |
| A2  | A backup file                                                           | It is searched, and opened without the key | No name, reference or email address can be found, and it can't be opened                              | Commands          |
| A3  | Staff are signed in and a password link is open                         | A backup is made and restored              | The new database has no session and no password link                                                  | Commands          |
| A4  | A ticket is saved while the backup runs, after its snapshot             | The backup is restored                     | The ticket isn't there, and the comparison still succeeds                                             | Commands          |
| A5  | A file with changed bytes, one that is cut off, and one for another key | Each is restored                           | Each fails with a reason, and no new database is left                                                 | Commands          |
| A6  | A backup whose summary doesn't match its records                        | It is restored                             | It fails and names the table, and no new database is left                                             | Commands          |
| A7  | A database with that name exists                                        | A restore into it                          | Refused. The database is unchanged                                                                    | Commands          |
| A8  | An unreadable key, or a database that can't be reached                  | A backup is made                           | It fails, and the directory holds no finished backup                                                  | Commands          |
| A9  | A backup                                                                | `--check`                                  | The same report, and the new database is gone afterwards                                              | Commands, By hand |
| A10 | A backup made at 08:00                                                  | It is restored later                       | The report says that everything recorded after 08:00 is missing                                       | Commands          |

## Verification and changes

- Repository instructions and test runner: [AGENTS.md](../AGENTS.md) and [backend guide](../apps/backend/AGENTS.md).
  - `bun run lint:fix`
  - `bunx turbo run lint format:check check-types test build --ui=stream`
  - `bun run --cwd apps/backend test:e2e` (needs PostgreSQL, GnuPG, and Docker or `pg_dump` 18)
- Evidence for review, 26 December 2026:
  - **A1 to A10:** pass, in `backup.e2e-spec.ts`. It also runs the real commands on a backup of several MB, with failing programs and Ctrl+C.
  - **By hand on the trial data (A1, A9):** pass. The schema of the restored database is the same too, compared with a separate `pg_dump`.
  - **In a real terminal:** the passphrase is asked for, and Ctrl+C at 7 different moments left no database, file or container.
  - **Independent review:** 11 defects, all fixed. The four serious ones: a restore of a large unreadable file ended as a success, a failing `pg_restore` made the command hang, a backup and a migration could block the whole shop, and Ctrl+C could leave customer data behind.
  - **Planted defects:** 11, all noticed by the tests.
  - **Not run:** a real schedule, storage at another provider, and a restore on another computer. Where backups are kept and who does this is still open.
- When expected behavior changes, update the affected criterion and its check in the same review.

## Further notes

- **Why not the hosting provider's snapshots?** They are useful too, but they sit with the same provider and account as the database. REC-01 asks for a separate copy.
- **Recovery time.** The commands report how long a restore took. What is acceptable is for the owner to decide.
