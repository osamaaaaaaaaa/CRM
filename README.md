# روافد — تطبيق الموبايل

عميل Flutter لمنصة روافد لإدارة المبيعات وعلاقات العملاء، على نفس قاعدة البيانات
اللي بيشتغل عليها الويب.

## التشغيل

    flutter pub get
    flutter run

## الاختبارات

    flutter test

## البناء

    flutter build apk --release --target-platform android-arm64

## Release signing

The release keystore is not in this repository. Create `android/key.properties`
(see `android/key.properties.example`) or set `RAWAFED_STORE_FILE`,
`RAWAFED_STORE_PASSWORD`, `RAWAFED_KEY_ALIAS` and `RAWAFED_KEY_PASSWORD`.
Every published build must be signed with the same key, or an installed copy
cannot be updated in place.
