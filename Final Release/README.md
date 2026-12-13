# Hayklor 2.3.0

[Android APK](Hayklor-2.3.0.apk) · [Source ZIP](hayklor-2.3.0-source.zip) · [zlib License](LICENSE) · [Release notes](RELEASE-AR.md) · [Earlier builds](../Historical%20Archive/)

Extract the source ZIP and open `hayklor/www/index.html` to run the web app. See `hayklor/DEVELOPMENT.md` in the archive for Android build notes and test instructions. Signing keys are excluded. The zlib license covers the Hayklor source. Bundled fonts retain their original licenses.

فكّ ضغط الشيفرة وافتح `hayklor/www/index.html` لتشغيل التطبيق في المتصفح. راجع ملاحظات الإصدار وخذ نسخة من بياناتك قبل تحديث أندرويد.

## Verification · التوثيق

- [Signed inventory](Hayklor-18.md) · [SSH signature](Hayklor-18.md.sig) · [Public key](kwrwzky.pub) · [Allowed signers](allowed_signers). The signed inventory lists the hashes of 18 historical HTML and APK files. Its description of source availability reflects the time of signing.
- [First timestamp](Hayklor-18-Timestamp.zip) covers the evidence bundle containing the inventory, signature and public verification files.
- [Second timestamp](Hayklor-History-Proof.zip) covers [HISTORY.md](HISTORY.md), which records the hash of the first timestamp bundle. Both bundles contain verification instructions.
- [SHA256SUMS.txt](SHA256SUMS.txt) lists the current files. The newly licensed source ZIP is outside the scope of the two earlier timestamps.

يحفظ الختم الأول بصمة حزمة أدلة التوقيع. يشمل الختم الثاني السجل الزمني الذي يتضمّن بصمة الحزمة الأولى. بقيت الوثائق الأصلية دون تغيير، حتى الإشارة القديمة إلى خصوصية المصدر. نُشرت الشيفرة برخصة zlib بعد إصدار الختمين، وبصمتها الحالية في ملف التحقّق المنفصل.
