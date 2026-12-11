# Crisis resources

The service is **not** a crisis line (SOP Part C2). These resources are shown
without login or payment: public `GET /crisis` page, an always-visible safety bar
on the session page, and in-supervisor-flow display. Safety-case creation never
depends on analytics or AI.

## Canonical numbers (verify monthly)

| Resource | Number | Source |
|---|---|---|
| Tele-MANAS (National Tele Mental Health Programme, Govt. of India) | **14416** (also 1800 891 4416) | tele-manas.mohfw.gov.in / MoHFW — re-verify at each check |
| India emergency (ERSS) | **112** | Govt. of India Emergency Response Support System — re-verify at each check |

The `/crisis` page additionally lists Vandrevala Foundation (+91 9999 666 555)
as listed in code; it is covered by the same monthly verification. KIRAN
(1800-599-0019) was removed from the page on 2026-11-17: the Government of
India announced its merger into Tele-MANAS on 2024-02-15 (PIB PRID 2006265),
and its current reachability is unverified. The page footer states that
verification is pending until this log has a real entry. This document asserts no new numbers and no clinical
language — it only assigns ownership and the log.

## Ownership

- **Monthly verification owner: TBD clinical lead.** The clinical lead validates
  the live resource list at least monthly and after any reported failure (SOP C2).
- Engineering owns: keeping the resources reachable without login/payment,
  the persistent safety bar, and the failover behavior (if the safety console
  fails: expose crisis resources prominently, notify the supervisor through a
  secondary channel, disable new sessions if safe supervision cannot be
  guaranteed — SECURITY_SAFETY.md §8).

## Verification log

| Date (UTC) | Verified by | Tele-MANAS 14416 | 112 | Page reachable logged-out | Notes / failures |
|---|---|---|---|---|---|
| _—_ | _—_ | _—_ | _—_ | _—_ | _Empty: first verification due before launch (clinical tabletop gate)._ |
