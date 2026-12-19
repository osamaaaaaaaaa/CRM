# rawafed_crm

A new Flutter project.

## Getting Started

This project is a starting point for a Flutter application.

A few resources to get you started if this is your first Flutter project:

- [Lab: Write your first Flutter app](https://docs.flutter.dev/get-started/codelab)
- [Cookbook: Useful Flutter samples](https://docs.flutter.dev/cookbook)

For help getting started with Flutter development, view the
[online documentation](https://docs.flutter.dev/), which offers tutorials,
samples, guidance on mobile development, and a full API reference.

## Release signing

The release keystore is not in this repository. Create `android/key.properties`
(see `android/key.properties.example`) or set `RAWAFED_STORE_FILE`,
`RAWAFED_STORE_PASSWORD`, `RAWAFED_KEY_ALIAS` and `RAWAFED_KEY_PASSWORD`.
Every published build must be signed with the same key, or an installed copy
cannot be updated in place.
