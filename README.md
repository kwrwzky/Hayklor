# Hayklor

**[Download Android APK](https://github.com/kwrwzky/Hayklor/raw/refs/heads/main/Final%20Release/Hayklor-2.3.0.apk)** · **[Browse source](https://github.com/kwrwzky/Hayklor/tree/main/Source%20Code)** · **[Download source ZIP](https://github.com/kwrwzky/Hayklor/raw/refs/heads/main/Final%20Release/hayklor-2.3.0-source.zip)** · [zlib License](LICENSE) · [العربية](#arabic)

**Hayklor 2.3.0** is an open-source, offline task planner and habit tracker for Android and the web. Turn your timetable into daily tasks, 48-hour goals and rotating activities. Log full or half sessions and see how consistently you follow through on each task.

**7 languages** · Local storage · No account required

[English guide](#english-guide) · [Release files and verification](Final%20Release/) · [17 earlier versions](Historical%20Archive/) · [Release history](#records)

> How can you complete **94.1%** of your plan while finishing only **66.7%** of your math practice? The [study plan below](#study-plan) shows how a task-by-task report reveals what an overall score can hide.

## English guide

[Study plan](#study-plan) · [Reading your results](#results) · [First-time setup](#first-steps) · [Changing the plan](#changes) · [Running Hayklor and keeping backups](#access) · [FAQ](#faq)

### Why 48 hours?

You want to solve ten math problems every two days. Sometimes you finish all ten in one sitting. Other times you solve five today and five tomorrow. You also want to review vocabulary twice **every day**. By the end of day one, five unsolved problems can still be on schedule, while a missed vocabulary session is already overdue.

Hayklor gives the math assignment a full 48-hour cycle. Vocabulary gets two separate 24-hour windows within that cycle. **You choose when the clock starts.** If you begin at 3 p.m. on Saturday, your vocabulary sessions reset at 3 p.m. on Sunday. You still have another day for math. At 3 p.m. on Monday, a new cycle begins and daily tasks reset again. Midnight has no effect on either deadline.

<a name="study-plan"></a>

### Turn a study timetable into a rotating schedule

A **front** (جبهة in Arabic, **task** in the English interface) is a recurring activity with its own progress, notes and history. Give it a name that defines one complete session, such as “Solve ten math problems.” The schedule determines when that session is due. You can change how often it appears and keep the same history.

Suppose you study three subjects and practice English. Enter these rules once.

| What you want to do | Where to set it up | What becomes due |
| --- | --- | --- |
| Solve ten math problems every two days | Add the task to **Pinned tasks**. | One math assignment per cycle. |
| Alternate physics and chemistry, then take a break | In **Rotation groups**, put Physics, Chemistry and **Skip a turn** in that order. | One science lesson per active turn. The group rests every third cycle. |
| Review English vocabulary twice a day | Set vocabulary to two repetitions in **Daily schedule**. | Two separate circles to fill every 24 hours. |

If the first turn is physics, the first four cycles look like this.

| Cycle | Due within 48 hours | First 24 hours | Second 24 hours |
| --- | --- | --- | --- |
| 1 | Math and physics | 2 vocabulary reviews | 2 vocabulary reviews |
| 2 | Math and chemistry | 2 vocabulary reviews | 2 vocabulary reviews |
| 3 | Math only | 2 vocabulary reviews | 2 vocabulary reviews |
| 4 | Math and physics | 2 vocabulary reviews | 2 vocabulary reviews |

In cycle 3, the science group takes a planned break without a penalty. Math and vocabulary continue as usual. **Upcoming cycles** shows the current cycle and the next five, so you can check the rotation before the next lesson is due.

<a name="results"></a>

### How to read your results

Imagine you finish physics, solve five of the ten math problems and complete all four vocabulary reviews. The same work answers four different questions.

| Question | Result | How Hayklor counts it |
| --- | --- | --- |
| How much of the cycle did I complete? | **75%** | One physics lesson plus half a math assignment gives 1.5 out of 2. Each required task on the cycle dial carries equal weight. |
| Did I meet my daily target? | **100% each day** | You logged two reviews in each 24-hour window. The daily indicator resets between windows. |
| How far did my math task advance? | **1 percentage point** | At 2% per full assignment, half adds 1 percentage point. A progress bar at 12% moves to 13%. |
| What goes into the longer-term report? | **5.5 out of 6** | The report counts 1.5 completed cycle tasks and 4 daily repetitions against 6 required units. |

#### How closely did you follow the plan?

Hayklor generates a report after every **30 closed cycles**. Open **Progress → Progress reports** to review it. The completion rate divides total credit earned by total work due across the reporting period. A cycle with more required work contributes more units to that calculation.

Suppose you repeat the example on every cycle with a science lesson. When science is on break, you finish all ten math problems and all four vocabulary reviews.

- **20 science cycles** contribute 110 completed units out of 120 due.
- **10 cycles with a science break** contribute 50 out of 50.
- **Overall completion is 160 out of 170, or 94.1%.** Math alone comes to **20 out of 30, or 66.7%**. You earned half credit 20 times and full credit 10 times.

That pattern gives you a specific change to try. On cycles when math and science fall together, reserve a second session for the remaining five problems. In the next report, compare your math completion rate with the previous period.

Reports also show full and half entries, the share of entries logged as halves, and how often you paused. Logging two halves earns one full unit of credit and counts as two half entries. Period comparisons appear once two comparable reports are available.

#### How far has a single task progressed?

Choose a progress rate from **0.01% to 5% per full completion**. For a goal of 50 equal practice sessions, set the rate to 2%. Starting at zero, 50 full sessions with no deductions fill the bar. The bar measures practice you logged. It cannot tell you how well you have mastered the subject.

- **Full and half credit.** A full entry adds one increment. A half entry adds half that amount and keeps its credit when the window closes.
- **Missed work.** At a normal reset, each required slot left completely empty costs one increment of that task’s progress, down to zero. Each empty daily circle counts separately when its 24-hour window ends.
- **Rate changes.** Changing the rate recalculates accumulated progress. To adjust how often a task comes up, edit its schedule and leave its rate alone.

Tap a task’s bar in **Progress** to inspect its history, peak progress, deductions and completion rate. For an overview, switch the chart between the last 5, 15 or 45 cycles. The current point moves as you log work. Cycles with no required cycle tasks have no point on the chart. You can also see your average over the last five scored cycles and your streak of cycles at **80% or higher**.

<a name="first-steps"></a>

### Set up your first schedule

1. Open **Progress → Tasks & schedule**. Rename an existing task or add a new one. Pick a category and a progress rate. Choose a name with a clear halfway point, such as “Read four pages.”
2. Use **Pinned tasks** for work due every cycle, **Rotation groups** for activities that take turns, or **Daily schedule** for tasks you repeat 1 to 10 times per 24 hours. Pinned tasks and rotation groups share a limit of ten slots. Each group uses one slot regardless of how many members it has.
3. Check **Upcoming cycles**. Changes to pinned tasks and rotation groups start next cycle. Daily edits take effect immediately, so check which circles you have already filled before reducing the repetition count.
4. Open **Cycle**. Tap **Log progress** twice within 0.75 seconds to record half. Repeat the double tap when you finish the rest. To log a full session in one go, press and hold for 0.9 seconds. **Undo** reverses the last step.
5. In **Notes**, leave yourself a starting point for next time. For example, “Finished problem 5. Retry problem 3 before moving on.” Hayklor saves the note with the task. Paste a lesson link into the note to keep it within reach.

To replay the 37-step walkthrough, open **Notes → Interactive guide**.

<a name="changes"></a>

### When your plans change

| Situation | What to do |
| --- | --- |
| You always stretch after swimming. | Link stretching to swimming in its rotation group. Both tasks gain or lose progress at their own rates, and each has its own completion history. They share one slot on the cycle dial. |
| You read a book outside your schedule. | Choose **Extra task** to log one optional activity per cycle. It contributes to your entries and task progress without adding a requirement to your report. |
| You know you will be away. | Open **Cycle timer**, choose **Pause** and set a return time for a break without penalties. Closing the app leaves the clock running. Hayklor accounts for elapsed windows when you return. |
| You want your revised schedule to start now. | Choose **Start next cycle now**. Review the closing preview and check **No penalty** before confirming. Daily tasks reset too. |
| A semester ends and you want to keep your results. | Archive the task from its history. It leaves the schedule and keeps its progress, notes and history. Choose a new schedule when you restore it. Permanent deletion erases its history. |

<a name="access"></a>

### Running Hayklor and protecting your data

[Download the source](https://github.com/kwrwzky/Hayklor/raw/refs/heads/main/Final%20Release/hayklor-2.3.0-source.zip) and extract the ZIP. Inside `hayklor/` you’ll find the web app in `www/`, the Android WebView project in `android/`, icon assets in `icons/` and regression tests in `tests/`. See [DEVELOPMENT.md](Final%20Release/DEVELOPMENT.md) for the build setup. Official signing keys and credentials are excluded.

Hayklor source code is available under the [zlib License](LICENSE). The fonts keep their own SIL Open Font License notices in `www/fonts/`.

- **Android** — [Download the APK](https://github.com/kwrwzky/Hayklor/raw/refs/heads/main/Final%20Release/Hayklor-2.3.0.apk) and install it on your device. You can enable reminders six hours before a cycle ends and one hour before daily tasks reset when work is still pending. You can also turn on a new-cycle notification. Delivery depends on notification permissions and battery settings.
- **Web** — Open `hayklor/www/index.html` from the extracted ZIP in a modern browser. Keep the accompanying files together. The app runs without a server. The web version does not provide background reminders.
- **Languages** — Choose Arabic, English, French, German, Spanish, Korean or Simplified Chinese. Open **Cycle → Language** just below **Appearance**.

**Before updating or switching devices**, open **Progress → Backups → Save file**. Check that the file exists where you saved it. Data stays on your device and does not sync automatically. You may need to restore a backup if you change browsers or move the web folder.

The readable `JSON` backup contains your schedule, notes, archive and history. Keep it private. Check the restore preview before replacing your current data. You can undo the most recent restore on that device. Keep a backup from your previous version if you may need to roll back. Older versions may be unable to read the archive and history introduced in 2.3.0.

<a name="faq"></a>

### Frequently asked questions

**Can Hayklor turn a photo or Excel timetable into tasks automatically?**

In 2.3.0 you enter your tasks and repetition rules manually. Hayklor then selects the tasks due each cycle and previews upcoming rotations. Import accepts Hayklor backups only.

**Can I schedule a class for a specific time?**

Hayklor works best for tasks you can finish within a flexible window. Keep a Tuesday 9 a.m. lecture in your calendar and use Hayklor to track the exercises and revision that follow it.

**Can I use it outside school?**

Yes. Pin a walk to every cycle, rotate between swimming, cycling and a rest turn, and set a daily goal of reading four pages. Each task keeps its own history, even when several tasks share a category.

[Back to top](#hayklor) · [العربية](#arabic) · [Release history](#records)

---

<a name="arabic"></a>

## الدليل العربي

**[تحميل تطبيق أندرويد (APK)](https://github.com/kwrwzky/Hayklor/raw/refs/heads/main/Final%20Release/Hayklor-2.3.0.apk)** · **[تصفّح الشيفرة](https://github.com/kwrwzky/Hayklor/tree/main/Source%20Code)** · **[تحميل الشيفرة المصدرية (ZIP)](https://github.com/kwrwzky/Hayklor/raw/refs/heads/main/Final%20Release/hayklor-2.3.0-source.zip)** · [رخصة zlib](LICENSE) · [الدليل الإنجليزي (English)](#english-guide)

**هايكلور 2.3.0** تطبيق مفتوح المصدر لتنظيم المهام وتتبّع العادات دون إنترنت على أندرويد والويب. حوّل جدولك إلى جبهات يومية وأهداف تمتدّ على 48 ساعة وأنشطة تتناوب بين الدورات. سجّل إنجازًا كاملًا أو نصف إنجاز وتابع مدى التزامك بكل جبهة على حدة.

**7 لغات** · بيانات محلية · بلا حساب

[ملفات الإصدار والتحقّق منها](Final%20Release/) · [أرشيف الإصدارات السابقة الـ17](Historical%20Archive/) · [سجلّ الإصدارات](#records)

[مثال عملي](#example) · [قراءة النتائج](#metrics) · [إعداد جدولك](#setup) · [تغيير الخطة](#changes-ar) · [التشغيل والخصوصية](#access-ar) · [أسئلة شائعة](#faq-ar)

> كيف يمكن أن تلتزم بـ **94.1٪** من جدولك وتنجز **66.7٪** فقط من خطّة الرياضيات؟ يوضّح [المثال الدراسي](#example) كيف تكشف تقارير الجبهات ما يخفيه المتوسط العام.

### لماذا 48 ساعة؟

تريد أن تحلّ عشر مسائل كل يومين. أحيانًا تحلّها دفعة واحدة، وأحيانًا تقسمها على جلستين. وفي الوقت نفسه، تريد مراجعة المفردات مرتين **كل يوم**. لو سجّلت الاثنين كعادتين يوميتين، فكيف تفرّق بين تأجيل نصف المسائل إلى الغد وتفويت مراجعة اليوم؟

في Hayklor تمنح المسائل دورة كاملة، وتضع المفردات في اليوميات. إذا بدأت السبت الساعة الثالثة عصرًا، تتجدّد المفردات الأحد في الثالثة، بينما يبقى أمامك يوم آخر لإكمال المسائل. الاثنين في الثالثة تنتهي الدورة وتبدأ التالية. **أنت تختار ساعة البداية**، لذلك لا يقطع منتصف الليل جلسة دراستك.

<a name="example"></a>

### من جدول دراسي إلى جبهات

**الجبهة** مهمة تحتفظ بتقدّمها وملاحظاتها وسجلّها عبر الدورات. خذ «حلّ عشر مسائل» مثلًا. اسم الجبهة يحدّد ما تعتبره إنجازًا كاملًا، وجدولها يحدّد متى يصبح ذلك الإنجاز مطلوبًا. تستطيع تغيير موعد ظهورها مع الاحتفاظ بما أنجزته فيها.

لنفترض أنك تدرس ثلاث مواد وتراجع الإنجليزية. أدخل خطتك مرة واحدة بهذا الشكل.

| ما تريد فعله | كيف تضبطه | ماذا يظهر لك؟ |
| --- | --- | --- |
| حلّ عشر مسائل رياضيات كل يومين | أضفها إلى «الثوابت» | التزام واحد في كل دورة |
| التناوب بين درس فيزياء ودرس كيمياء ثم راحة | أنشئ مجموعة تدوير فيها الفيزياء ثم الكيمياء ثم «تخطي تدويرة» | درس واحد عندما يحين دوره، وراحة للمجموعة في الدور الثالث |
| مراجعة مفردات الإنجليزية مرتين يوميًا | اختر مرتين في «الجدول اليومي» | دائرتان مستقلّتان كل 24 ساعة |

إذا بدأت المجموعة بدور الفيزياء، فهذه أول أربع دورات متتالية.

| الدورة | مهام الـ48 ساعة | اليوم الأول | اليوم الثاني |
| --- | --- | --- | --- |
| 1 | رياضيات وفيزياء | مراجعتان | مراجعتان |
| 2 | رياضيات وكيمياء | مراجعتان | مراجعتان |
| 3 | رياضيات فقط | مراجعتان | مراجعتان |
| 4 | رياضيات وفيزياء | مراجعتان | مراجعتان |

في الدورة الثالثة تستريح من درس العلوم دون خصم. تستمر الرياضيات والإنجليزية كالمعتاد. تعرض **الخارطة القادمة** الدورة الحالية والخمس التالية، فبإمكانك معاينة التناوب قبل أن يحين دور أي مادة.

<a name="metrics"></a>

### كيف تقرأ النتائج؟

لنفترض أنك أنهيت درس الفيزياء، وحللت خمس مسائل من عشر، وأتممت مراجعات الإنجليزية الأربع. كيف تظهر هذه الحصيلة في التطبيق؟

| السؤال | النتيجة | كيف حُسبت؟ |
| --- | --- | --- |
| كم أنجزت من مهام الدورة؟ | **75٪** | درس كامل ونصف حصة رياضيات من أصل التزامين. لكل مهمة الوزن نفسه في قرص الدورة. |
| هل أكملت يومياتي؟ | **100٪ في كل يوم** | سجّلت مراجعتين من اثنتين في كل نافذة يومية. يتجدّد المؤشر بعد كل 24 ساعة. |
| كم أضفت إلى جبهة الرياضيات؟ | **نقطة مئوية واحدة** | إذا ضبطت معدل النمو على 2٪ للإنجاز الكامل، يضيف النصف 1٪. ينتقل شريط الجبهة مثلًا من 12٪ إلى 13٪. |
| ماذا يدخل في تقرير الالتزام؟ | **5.5 من 6** | تُضاف حصيلة الدورة والمراجعات الأربع إلى مجاميع فترة التقرير. |

#### التزامك بالخطة

بعد كل **30 دورة مغلقة** يصدر تقرير يجمع ما أنجزته ويقسمه على ما استحقّ عليك خلال الفترة. في المثال، إذا كرّرت الحصيلة نفسها في كل دورة فيها درس علوم، وأكملت الرياضيات والمراجعات في دورات الراحة، فستكون النتيجة كالتالي.

- 20 دورة فيها درس علوم، أنجزت فيها 110 وحدات من أصل 120.
- 10 دورات استراحت فيها مجموعة العلوم، أنجزت فيها 50 وحدة من أصل 50.
- المحصّلة **160 من 170، أي 94.1٪**. عند فتح تفاصيل الجبهات تجد أن الرياضيات وحدها سجّلت **20 من 30، أي 66.7٪**.

هنا يفيدك التفصيل. قد يبدو جدولك ناجحًا عند النظر إلى الإجمالي، ثم تكتشف أن النقص كلّه في أيام اجتماع الرياضيات مع درس العلوم. جرّب توزيع المسائل على جلستين في تلك الدورات، وقارن التزام الرياضيات في التقرير التالي.

يعرض التقرير أيضًا عدد التسجيلات الكاملة والنصفية، ونسبة التسجيلات النصفية، ومرّات التوقّف. تسجيل نصفين يُعطيك وحدة إنجاز كاملة ويظهر كتسجيلين نصفيين. تبدأ المقارنة بالفترة السابقة عند توفّر فترتين قابلتين للمقارنة.

#### تقدّم الجبهة

لكل جبهة معدل نمو تختاره بين **0.01٪ و5٪** للإنجاز الكامل. استخدمه لتحديد معنى الشريط بالنسبة لك. إذا كان هدفك 50 حصة متساوية، فمعدل 2٪ يوصلك من الصفر إلى 100٪ بعد 50 حصة كاملة دون خصومات. يقيس الشريط ما سجّلته وفق هذا المعيار، ولا يختبر إتقانك للمادة.

- **إنجاز كامل** يضيف قيمة المعدل. **نصف إنجاز** يضيف نصفها ويبقى محفوظًا عند الإغلاق.
- **خانة مستحقّة فارغة** تخصم عند الإغلاق العادي قيمة إنجاز كامل من رصيد الجبهة، حتى حدّ الصفر. في اليوميات يُطبَّق ذلك على كل دائرة فارغة عند تجددها.
- **تغيير المعدل** يعيد حساب التقدّم المتراكم. إذا أردت فقط تغيير عدد مرات ظهور المهمة، عدّل جدولها واترك المعدل كما هو.

اضغط شريط الجبهة في **القياس** لترى منحنى التقدّم والذروة والخصومات والالتزام. ولرؤية أدائك العام، اختر آخر 5 أو 15 أو 45 دورة. تظهر النقطة الحالية أثناء العمل، وتُستبعد الدورات الخالية من مهام الدورة من الرسم. تجد أيضًا متوسط آخر خمس دورات لها نتيجة وسلسلة الدورات التي بلغت فيها 80٪ فأكثر.

<a name="setup"></a>

### كيف تبني جدولك الأول؟

1. افتح **القياس ← المهام والجدول**. جرّب إعادة تسمية مهمة موجودة أو أضف جبهة جديدة. اختر فئتها ومعدل نموّها. اكتب اسمًا تستطيع الحكم على نصفه، مثل «قراءة أربع صفحات».
2. ضع المهمة في **الثوابت** إذا أردتها كل دورة، أو في **مجموعات التدوير** إذا كانت تتناوب مع غيرها، أو في **الجدول اليومي** إذا أردت من مرة إلى عشر مرات كل 24 ساعة. تتّسع الدورة لعشر خانات مشتركة بين الثوابت ومجموعات التدوير. تشغل المجموعة خانة واحدة مهما تعدّد أعضاؤها.
3. راجع **الخارطة القادمة**. تسري تعديلات الثوابت والتدوير من الدورة التالية. تسري تعديلات اليوميات فورًا، لذلك راجع الدوائر المسجّلة قبل تقليل عددها.
4. افتح **الدورة**. لتسجيل النصف، انقر زر الإنجاز مرتين خلال 0.75 ثانية. كرّر النقرتين لإكمال الباقي، أو اضغط مطولًا 0.9 ثانية لتسجيل الإنجاز كاملًا من البداية. يعيدك **تراجع** خطوة واحدة.
5. اترك في **الملاحظات** نقطة انطلاقك للمرة القادمة، مثل «توقفت عند المسألة 5. أعد تجربة السؤال 3 قبل أن تكمل». تُحفظ الملاحظة مع الجبهة ويمكنك إرفاق رابط الدرس فيها.

يمكنك إعادة الجولة المكوّنة من 37 خطوة من **الملاحظات ← الشرح التفاعلي**.

<a name="changes-ar"></a>

### عندما تتغيّر الخطة

| الموقف | ما يمكنك فعله |
| --- | --- |
| تتمدّد كلما مارست السباحة | اربط التمدّد بالسباحة كجبهة مرافقة. يتأثر رصيد كل جبهة وفق معدلها، ويُحسب التزام كل منهما في سجلّها. تظهران على قرص الدورة كالتزام واحد. |
| قرأت خارج جدولك | اختر «تفرّع عفوي» لتسجيل إنجاز إضافي مرة واحدة في الدورة. يضاف إلى تسجيلاتك وتقدّم الجبهة دون زيادة المطلوب منك في تقرير الالتزام. |
| تعرف أنك ستنقطع مؤقتًا | افتح «ساعة الدورة» واختر «تعثر» وحدّد وقت الاستئناف لوقفة بلا خصم. إغلاق التطبيق وحده يترك الساعة تعمل، وتُحتسب الفترات الفائتة عند العودة. |
| تريد تطبيق الجدول الجديد مبكرًا | اختر «بدء الدورة القادمة الآن». راجع معاينة الإغلاق وحالة «بلا خصم» قبل التأكيد. تبدأ اليوميات من جديد أيضًا. |
| انتهى فصل دراسي وتريد الاحتفاظ بنتائجه | أرشف الجبهة من سجلّها. تخرج من الجدول وتحتفظ بتقدّمها وملاحظاتها وسجلّها. عند استعادتها تختار لها موعدًا جديدًا. الحذف النهائي يمحو سجلّها. |

<a name="access-ar"></a>

### التشغيل والخصوصية

[حمّل الشيفرة المصدرية](https://github.com/kwrwzky/Hayklor/raw/refs/heads/main/Final%20Release/hayklor-2.3.0-source.zip) وفكّ ضغط الملف. داخل `hayklor/`، يحتوي المجلّد `www/` على تطبيق الويب و`android/` على مشروع أندرويد و`icons/` على الأيقونات و`tests/` على الاختبارات. يشرح ملف [DEVELOPMENT.md](Final%20Release/DEVELOPMENT.md) متطلبات البناء. لا تتضمن الحزمة مفاتيح التوقيع الرسمية أو بيانات الدخول.

شيفرة Hayklor متاحة بموجب [رخصة zlib](LICENSE). تحتفظ الخطوط بتراخيصها المستقلة من نوع SIL Open Font License داخل `www/fonts/`.

- **أندرويد** — [نزّل ملف APK](https://github.com/kwrwzky/Hayklor/raw/refs/heads/main/Final%20Release/Hayklor-2.3.0.apk) وثبّته على جهازك. تستطيع تفعيل تذكير قبل نهاية الدورة بست ساعات، وآخر قبل تجدّد اليوميات بساعة عند بقاء مهام، وإشعار ببداية الدورة. يعتمد وصول التنبيهات على إذن الإشعارات وإعدادات البطارية.
- **الويب** — بعد فكّ الضغط، افتح `hayklor/www/index.html` في متصفّح حديث. احتفظ بالملفات المرافقة في مكانها. تعمل الواجهة دون خادم، ولا تعتمد نسخة الويب على تذكيرات في الخلفية.
- **اللغات** — العربية والإنجليزية والفرنسية والألمانية والإسبانية والكورية والصينية المبسطة. غيّر اللغة من تبويب «الدورة» أسفل «المظهر».

**قبل التحديث أو تغيير الجهاز**، افتح **القياس ← النسخ الاحتياطي ← حفظ ملف** وتحقّق من وجود الملف. البيانات محلية ولا تتزامن تلقائيًا بين الأجهزة. قد تحتاج إلى الاستعادة إذا غيّرت المتصفّح أو نقلت مجلّد الويب.

تتضمّن نسخة `JSON` جدولك وملاحظاتك وأرشيفك وسجلّك، ويمكن قراءة محتواها، فاحتفظ بها في مكان خاص. راجع معاينة النسخة قبل الاستعادة. يمكنك التراجع عن آخر استعادة على الجهاز. احتفظ بنسخة من إصدارك السابق إذا كنت تنوي الرجوع إليه، فالإصدارات الأقدم قد لا تقرأ سجلّ 2.3.0 وأرشيفه.

<a name="faq-ar"></a>

### أسئلة شائعة

**هل أستطيع إعطاء Hayklor صورة جدولي أو ملف Excel ليحوّله تلقائيًا؟**

في 2.3.0 تُدخل المهام وقواعد التكرار يدويًا. بعد الإعداد، يحدّد التطبيق تلقائيًا ما يحين دوره ويعرض الدورات المقبلة. الاستيراد مخصّص لنسخ Hayklor الاحتياطية.

**هل يناسبني إذا كنت أحتاج موعدًا محدّدًا لكل درس؟**

يناسبك إذا كان المهم أن تُنجز الدرس داخل فترة زمنية مرنة. إذا كان عليك حضور محاضرة الثلاثاء الساعة التاسعة، احتفظ بموعدها في التقويم واستخدم Hayklor لمتابعة حلّ تمارينها ومراجعتها.

**هل يمكنني استعماله خارج الدراسة؟**

نعم. مثلًا، اجعل المشي ثابتًا، ودوّر بين السباحة وركوب الدراجة والراحة، وضع قراءة أربع صفحات في اليوميات. لكل جبهة سجلّ مستقل، حتى لو جمعت أكثر من جبهة في فئة واحدة.

---

<a name="records"></a>

## Release history · سجل الإصدارات

This index covers 18 builds from 0.10.0 through 2.3.0, sorted by version. The index was compiled on December 13, 2026. That date does not establish when each build was published. To check a copy, compare both its size in bytes and its `SHA-256` digest with the row for that version.

يوثّق الفهرس 18 إصدارًا من 0.10.0 إلى 2.3.0. أُعدّ في 13 ديسمبر 2026، ورتّبت الملفات حسب رقم الإصدار. تاريخ إعداد الفهرس لا يحدّد تواريخ النشر. لمقارنة ملف لديك بالنسخة المحفوظة، طابق حجمه بالبايت وبصمة `SHA-256` مع صف الإصدار نفسه.

<details>
<summary>عرض بصمات الإصدارات والأرشيف · Release fingerprints and archive verification</summary>

The [signed inventory](Final%20Release/Hayklor-18.md) covers the HTML and APK files below. The source ZIP was published under zlib after the two timestamps. Use the [release checksums](Final%20Release/SHA256SUMS.txt) to verify it.

يشمل [السجل الموقّع](Final%20Release/Hayklor-18.md) ملفات HTML وAPK أدناه. نُشر ملف الشيفرة برخصة zlib بعد إصدار الختمين. للتحقّق منه، استخدم [بصمات الإصدار](Final%20Release/SHA256SUMS.txt).

| Version | Format | Bytes | SHA-256 |
|---|---|---:|---|
| 0.10.0 | HTML | 30619 | `de50fd64914445deaae7249451cf46f129f297c2fc1ff75513a86f97bf5dcf39` |
| 0.20.0 | HTML | 64694 | `fdd1afc99061ff1dc1767ab5cbaa769aae907682a9a70e80564b61feed088ec8` |
| 0.24.0 | HTML | 81426 | `d0b44244586c6e770d0983d612d7429b5ae7468860a265567b365055b33d878f` |
| 0.26.0 | HTML | 85513 | `29e55067383ac4532d6dc7834adfa6d1de365f0fca783bb5a42c767bffb4c2dd` |
| 0.32.0 | HTML | 97817 | `1bd71f65aa352c8d9b54d04638e238a2e064aea1555749eabb07886c10aa8bec` |
| 0.34.0 | HTML | 100682 | `14c3c85228f8d892e194509db304c33272963264b1947fdef195ac46a6985bcd` |
| 0.36.0 | HTML | 102099 | `6fea58d99b45760dd025662acf9f20aef552ea2f091772c96ee8d81e37bbca1c` |
| 0.42.0 | HTML | 111323 | `904937ac1d6ca729ad886206f3977cdb2485b8ca70af630a41085ceb6309feb6` |
| 0.43.0 | HTML | 114606 | `5f6c5d88777095c71a30f48015fb103d5d16d8b0d7fa6c53265698fce0c3479c` |
| 0.52.0 | HTML | 119335 | `dac793edeea34a6744e3cbca19327a9f66e45c47d06826525977d953c18025f0` |
| 0.64.0 | HTML | 120647 | `f30bf1f5400e20d4c0b8b9e752f89600a4dcd3508a85d30a7dbf6c15fc27be31` |
| 0.72.0 | HTML | 125333 | `a1ac3758a2ef70aa726910d963804d3d06b4d582c6d3d057fec7a9e33154d038` |
| 1.0.0 | APK | 34134769 | `8c20d40d9255f92ef326d6baf1659bee97cd03b8ce548799b4b925baf512d03d` |
| 2.0.0 | APK | 2268448 | `48543dcf0ed1487f3326e1f6737a71528b181bcadf687fe1b446c1f05d7ea85b` |
| 2.1.0 | APK | 2276858 | `0432369254baa17d50f88ebee7adff9be0e5151292e94d6fef3357d6e001333b` |
| 2.1.1 | APK | 2280957 | `5fcddd9d65289a156fa856cbc66e579c851e1a20bb224253ffd063df5bbabb2f` |
| 2.2.0 | APK | 2338857 | `ac0f549ab9b7ecd46529019f1624ab9d462c5876c6637bc64556b20184c7ef43` |
| 2.3.0 | APK | 2362385 | `6b974013a3912d230e1855da0d758e4da603a8194652840c7705b0567275b1cb` |

### Archive verification · التحقّق من الأرشيف

These two hashes identify the original inventory and its private preservation archive. For the downloadable files, use the [Historical Archive checksums](Historical%20Archive/SHA256SUMS.txt). For 1.0.0, compare the extracted APK with the table above.

تخصّ البصمتان التاليتان الفهرس الأصلي ونسخة الحفظ الخاصة. للتحقّق من الملفات المنشورة، استخدم [بصمات الأرشيف](Historical%20Archive/SHA256SUMS.txt). للإصدار 1.0.0، قارن بصمة ملف APK بعد استخراجه بالجدول أعلاه.

**Inventory manifest (manifest.json)**

    e3d5a68ba3de13095be1fa20185e887c30a7286a0c5597d47bfb6d5506402012

**Private archive (original ZIP bytes)**

    5bea5982eb77a76036c8b63c8b4a0c565e699b017271e038ac34e00a11c59792

</details>

© 2026 [kwrwzky](https://github.com/kwrwzky) · Hayklor · [zlib License](LICENSE)
