# 201 - Password Strength Analyzer (Cybersecurity)

Part of the TOUSI 280 project plan, Cybersecurity series. An offline tool that
explains why a password is weak or strong, using real entropy maths and
pattern detection. Everything runs in the browser: no network calls, no
storage, the typed password never leaves the page.

## How to run

Open `index.html` in any browser (double-click it). No server or internet
needed.

## Features

- Entropy in bits: length x log2(character pool size), with the pool built
  from the character sets actually used (lowercase 26, uppercase 26, digits
  10, symbols 33, space 1, non-ASCII bonus).
- Adjusted entropy: penalties for common passwords (built-in list, including
  leetspeak variants like p@ssw0rd), dictionary words, sequences (abc, 123),
  keyboard walks (qwerty, asdf), repeated characters/patterns and years.
- Strength meter with a 0-4 score and label from Very weak to Very strong.
- Crack-time estimates for four labelled attack scenarios (rate-limited
  online, unthrottled online, offline slow hash, offline fast hash on GPUs),
  assuming the attacker tries half the combinations on average.
- Character-set checklist and personalised tips.
- Strong password generator using crypto.getRandomValues with rejection
  sampling (no modulo bias), guaranteed to include every selected character
  type, length 8-64, with copy and analyze actions.

## Honest limits

Entropy maths assumes truly random characters. The pattern penalties are an
educational approximation, not a guarantee: a password rated strong here can
still be weak if it is reused, based on personal information, or already
leaked. The common-password and dictionary lists are small samples, not the
millions of entries real attackers use. Crack times depend heavily on how a
site hashes and stores passwords.

## Safety

For your own passwords and learning only. Never test other people's
passwords or systems without their permission. Do not type a real password
you depend on into any web page, including this one - test samples instead,
and use a password manager plus two-factor authentication for real accounts.

Built by MITHAIGHAR TOUFIQ
