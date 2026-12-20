> Historical reference from before the Express/SQLite rewrite. For current scope and commands, see [README](../README.md) and [the active foundation plan](FOUNDATION_PLAN.md). The full earlier implementation is retained in Git tag `legacy/dotnet-postgres`.

# مرور قابلیت‌های UniOps Sales برای هستهٔ Ticketing Platform

تاریخ مرور: ۲۰۲۶-۱۱-۱۵. نسخهٔ UniOps: `3a13a05f8c3bea00233dcd0465b9fc733a1fa141`؛ HEAD محلی با HEAD مخزن remote برابر بود و تغییر ثبت‌نشده‌ای وجود نداشت. نسخهٔ مبنای Ticketing Platform: `599a978`.

این گزارش فهرست قابلیت‌ها، بررسی قراردادها و مسیرهای اصلی پیاده‌سازی، اجرای تست‌های frontend و کنترل‌های ایستای backend است؛ ادعای بررسی خط‌به‌خط تمام کد، آزمون عملی همهٔ اتصال‌ها یا تأیید استقرار production ندارد. کد UniOps و OBP تغییر نکرد. فهرست دامنهٔ مرور در انتهای گزارش آمده است.

## نتیجه و پیشنهاد اصلی

دارایی قابل استفادهٔ Sales فقط DataTable نیست. سه لایهٔ `primitives → resource → patterns`، همراه با قراردادهای backend، یک مبنای مناسب برای فهرست‌ها و جزئیات رکورد و فرم‌ها ساخته‌اند. در پروژهٔ مقصد باید این الگوها با تم OBP، هویت و مجوزهای فعلی، شناسه‌های خارجی opaque و backend دات‌نت ترکیب شوند.

بخش‌های مهمی که هنوز در Ticketing نداریم: نماهای شخصی در سرور، metadata فهرست، جست‌وجوی پیشرفته، پیام‌های یکپارچهٔ هر فهرست/رکورد، RecordSheet کامل، حفاظت متن ذخیره‌نشده و قرارداد عمومی کنترل تعارض ویرایش. پیاده‌سازی پایهٔ جدول و کنترل‌های refresh/download قبلاً منتقل شده، اما این به معنی انتقال کل لایهٔ Sales نیست.

وضعیت‌های جدول‌ها: «موجود» یعنی پیاده‌سازی مرتبط در مقصد وجود دارد؛ «بخشی» یعنی فقط قسمتی منتقل یا مشابه آن موجود است؛ «پیشنهاد» به معنی قابلیت پیاده‌سازی‌شده یا تصمیم تأییدشده نیست.

## فهرست قابلیت‌های UI و میزان انتقال

مسیرها در این بخش نسبت به `UniOps/sales/src/platform-ui/` هستند.

| قابلیت و شواهد کد                                                                                                                                            | وضعیت در Ticketing                                              | پیشنهاد و کاربرد                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| مرز یک‌طرفهٔ primitives/resource/patterns؛ `README.md`، `index.ts`، `importRule.test.ts` و `sales/eslint.config.js`                                          | بخشی؛ اجزای مشترک داریم، کنترل معماری متناظر نداریم             | اولویت بالا؛ قرارداد عمومی و آزمون جلوگیری از وابستگی هسته به feature                        |
| `patterns/ListPage.tsx`، `patterns/QueryTable.tsx`: ترکیب فهرست، query، detail، toolbar و loading/error                                                      | بخشی؛ TicketsPage این مسئولیت‌ها را مستقیماً ترکیب می‌کند       | یک الگوی مشترک سبک با composition؛ بدون اجباری‌کردن API فروش                                 |
| `resource/querySpec.ts`: چند sort با اولویت، فیلتر تایپ‌شده، range/null، مقدارهای چندگانه و حداکثر سه سطح گروه‌بندی                                          | بخشی؛ query فعلی status/priority/search و یک sort دارد          | گسترش هماهنگ API و UI با whitelist و محدودیت‌های صریح                                        |
| `resource/listMeta.ts` و `patterns/ColumnMenu.tsx`: نوع، label، operator، sortable/groupable و ستون‌های اضافی از metadata                                    | پیشنهاد                                                         | انتخاب ستون و ساخت جست‌وجو از قرارداد مشترک؛ نام ستون فیزیکی DB وارد UI نشود                 |
| `patterns/SearchPanel.tsx`، `patterns/listView.ts`، `patterns/FilterChips.tsx`                                                                               | بخشی؛ فیلترهای ساده موجود                                       | جست‌وجوی چندشرطی، بازهٔ تاریخ، اپراتورها و حذف هر شرط از chip                                |
| `resource/viewState.ts`، `resource/viewsApi.ts`، `patterns/views.ts` و `ViewPicker.tsx`: نماهای سیستمی/شخصی، save-as، rename، delete، default، dirty و stale | بخشی؛ فقط یک query پیش‌فرض در مرورگر ذخیره می‌شود               | اولویت بالا؛ ذخیرهٔ query، sort، grouping، ترتیب/نمایش ستون‌ها و refresh در DB خود پلتفرم    |
| `primitives/DataTable.tsx`: header/body/footer، sort، grouping، expand، row actions                                                                          | موجود در سطح primitive، با اصلاحات مستقل مقصد                   | نسخهٔ اصلاح‌شدهٔ مقصد حفظ شود؛ هیچ جایگزینی کامل با نسخهٔ مبدأ صورت نگیرد                    |
| `primitives/TableCard.tsx` و `BusyBar.tsx`: viewport fit، اسکرول داخلی، header/footer ثابت، راهنمای اسکرول افقی                                              | بخشی؛ primitiveها موجودند                                       | اتصال fit/statusBar به الگوی فهرست و سنجش روی موبایل                                         |
| `patterns/QueryTable.tsx`: totals کل نتیجه و گروه‌ها، هشدار groups_truncated                                                                                 | پیشنهاد؛ گزارش تیکت فعلاً aggregates اختصاصی دارد               | تعدادهای گروه از سرور؛ جمع یا count صفحهٔ فعلی به‌جای کل نتیجه نمایش داده نشود               |
| `primitives/ColumnChooser.tsx`، `patterns/sorting.ts` و `ColumnMenu.tsx`                                                                                     | بخشی؛ chooser و reorder داریم                                   | ذخیرهٔ layout در view و افزودن multi-sort/group menu                                         |
| `primitives/columns.tsx` و `cells.tsx`: factory تایپ‌شدهٔ ستون‌ها، تاریخ، زمان نسبی، شمارش معکوس، وضعیت، عدد، tags، reference و file                         | بخشی؛ ستون‌های ticket جدا شده‌اند                               | اولویت بالا برای سازگاری همهٔ فهرست‌ها؛ SLA countdown بعد از تعریف معتبر due date            |
| `primitives/useNow.ts` و `format.ts`: clock مشترک و formatterهای متمرکز                                                                                      | بخشی؛ تنظیم locale/timezone از OBP داریم                        | اتصال formatter به تنظیمات موجود؛ date-only با timestamp یکسان فرض نشود                      |
| `patterns/RecordSheet.tsx` و `recordSheetHost.ts`: header ثابت، facts، actions/More، previous/next، J/K، tabهای lazy و شمارنده                               | بخشی؛ Sheet و دو تب تیکت موجود                                  | یک RecordSheet عمومی روی Radix Sheet فعلی؛ حفظ query parameterها و شناسه‌های opaque          |
| `RecordSheet`، `resource/viewRequests.ts` و `patterns/openRecord.ts`: رفتن به رکورد/تب از سایر صفحات، حفظ تب انتخاب‌شده و تمام‌عرض                           | بخشی؛ لینک واقعی جزئیات تیکت موجود                              | cross-link استاندارد از داشبورد و گزارش به رکورد/نمای فیلترشده؛ URL قابل اشتراک بماند        |
| `primitives/unsaved.ts` و `patterns/AskHost.tsx`: scope مستقل فرم/تب/پنجره و تأیید خروج                                                                      | پیشنهاد؛ یادداشت نوشته‌شده با بستن Sheet از دست می‌رود          | اولویت فوری حتی در فاز فقط‌خواندنی؛ حفاظت یادداشت داخلی                                      |
| `patterns/SchemaForm.tsx`، `zodResolver.ts` و `formValues.ts`: validation، changesOnly، empty→null، خطای سرور روی فیلد                                       | پیشنهاد در لایهٔ فرم‌های ثابت؛ Form Builder مستقل OBP موجود است | فرم‌های ثابت typed جای Form Builder را نمی‌گیرند؛ اجزای input و خطای مشترک یکسان شوند        |
| `FieldSpec`: section، advanced، showWhen، alwaysSent، reference و multiselect؛ `SchemaFields`                                                                | پیشنهاد                                                         | فرم پیکربندی و بعداً فرم تیکت native؛ API عمومی کوچک و با تست                                |
| `patterns/editVersion.ts` و `ChangedElsewhere.tsx`: نسخهٔ شروع ویرایش، حفظ ورودی کاربر، Reload و پذیرش نسخهٔ ذخیرهٔ موفق خود کاربر                           | پیشنهاد                                                         | قرارداد کامل UI/API با Conflict؛ فاز دوم برای ویرایش تیکت لازم است                           |
| `patterns/MasterDetailForm.tsx`، `primitives/EditableTable.tsx` و `editableColumns.tsx`: header+lines، preview، خطاهای سطری و submit واحد                    | پیشنهاد در فاز دوم                                              | قابلیت reusable برای فرم‌های دارای جزئیات؛ منطق سفارش/قیمت/واحد وارد هسته نشود               |
| `primitives/Autocomplete.tsx`، `MultiSelect.tsx`، `MultiChoice.tsx`، `Combobox.tsx` و `submitOnEnter.ts`                                                     | بخشی؛ همهٔ الگوهای Sales منتقل نشده‌اند                         | انتخاب‌گرهای قابل جست‌وجو و رفتار Enter/IME استاندارد؛ پیشنهاد مقادیر حساس opt-in باشد       |
| `patterns/notices.ts` و `TableStatusBar.tsx`: پیام scoped، replace با key، dismiss، خطای ماندگار، retry و تاریخچهٔ ۲۰ پیام جلسه                              | بخشی؛ پیام‌ها و status پراکنده‌اند                              | اولویت بالا؛ پیام refresh، export و mutation در یک ناحیهٔ دسترس‌پذیر قرار بگیرند             |
| `patterns/ActionButton.tsx`، `DownloadButton.tsx` و `useAction.ts`                                                                                           | بخشی؛ wrapperهای تست‌شده منتقل شده‌اند                          | تکمیل اتصال به notice scope؛ invalidation سراسری مبدأ به مقصد کپی نشود                       |
| `patterns/RowActions.tsx` و `ConfirmAction.tsx`: عملیات سطری، مجوز، تأیید، reason اجباری و جلوگیری از submit تکراری                                          | پیشنهاد                                                         | برای عملیات مدیریتی و فاز دوم؛ فاز اول source ticket همچنان بدون write                       |
| `patterns/RefreshControl.tsx` و `useRefresh.ts`: manual/auto، تشخیص تغییر، highlight، incidental arrival و follow شدن detail از list                         | بخشی؛ manual/auto و diff فهرست منتقل شده                        | اتصال refresh جزئیات و مشاهدهٔ همهٔ ورودی‌های cache؛ حفظ cancellation و scoped feedback مقصد |
| `patterns/CrudPage.tsx` و `resource/ResourceClient.ts`: create/update/deactivate، فرم standard، read-only بدون write permission                              | پیشنهاد برای داده‌های داخلی پلتفرم                              | `ReadOnlyResource` از `WritableResource` جدا باشد؛ این client به منبع قدیمی متصل نشود        |
| CSV import با dry-run، before/after و خطاهای سطر/ستون؛ `CrudPage.tsx` و `DiffTable.tsx`                                                                      | بخشی؛ زیرساخت import عمومی OBP موجود، به تیکت متصل نیست         | الگوی مهم برای مهاجرت فاز دوم؛ نیازمند تطبیق، id mapping و rollback                          |
| `primitives/Timeline.tsx`، `Copy.tsx`، `TrackingLink.tsx`، `DetailList.tsx` و `patterns/Section.tsx`                                                         | بخشی؛ معادل‌هایی در OBP وجود دارد                               | یک پیاده‌سازی واحد انتخاب شود؛ timeline تاریخچهٔ تیکت و copy شماره ارزش مستقیم دارند         |
| `primitives/IconButton.tsx`، `TipButton.tsx` و `patterns/ToolbarPopover.tsx`: toolbar فشرده با tooltip، badge و accessible name                              | بخشی؛ دکمه‌های فعلی بیشتر متنی هستند                            | بهبود تراکم جدول دسکتاپ؛ اندازهٔ قابل لمس و رفتار focus موبایل حفظ شود                       |
| `patterns/address.ts` و `AddressFields.tsx`                                                                                                                  | پیشنهاد اختصاصی و کم‌اولویت                                     | قواعد نشانی کانادا برای هستهٔ تیکت ضروری نیست؛ فقط الگوی فرم قابل استفاده است                |
| `resource/businessError.ts` و `patterns/ErrorMessage.tsx`: error code، details.field و details.errors                                                        | بخشی؛ API مقصد ProblemDetails و message دارد                    | نگاشت تایپ‌شدهٔ خطا و correlationId؛ قرارداد موجود backend بدون نیاز جایگزین نشود            |

## backend و الگوهای طراحی

مسیرها نسبت به `UniOps/sales-api/app/platform/` هستند. الگوها برای دات‌نت بازطراحی می‌شوند؛ کد SQLAlchemy به پروژهٔ مقصد اضافه نمی‌شود.

| قابلیت                                                                                 | شواهد                                       | وضعیت/تصمیم پیشنهادی                                                                                       |
| -------------------------------------------------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| پایه‌های Entity/Audited/Versioned/Deactivatable/SoftDeletable با وراثت کم‌عمق          | `entities.py`                               | audited base مقصد موجود؛ version و سیاست deactivate/soft-delete باید با هر entity تعریف شود                |
| authorization پیش از خواندن/نوشتن، system actor صریح و cache مجوز در هر UoW            | `authorization.py`، `services.py`           | service authorization مقصد موجود؛ system bypass عمومی ساخته نشود                                           |
| ReadOnlyService / CrudService / CommandService و hookهای validate/enrich               | `services.py`                               | قراردادهای read-only و authorized service مقصد حفظ؛ enrich گروهی برای جلوگیری از N+1 مفید است              |
| Unit of Work، domain events و audit در تراکنش واحد                                     | `uow.py`، `events.py`، `audit.py`           | برای یادداشت مقصد موجود؛ تست شکست عملیات چندسرویسی و rollback audit/outbox اضافه شود                       |
| Repository با allowlist sort/filter، stable ordering، metadata و suggestions           | `repository.py`، `query.py`                 | قرارداد provider مستقل از SQL؛ اجرای هر اپراتور توسط adapter واقعی آزموده شود                              |
| count روی کلید و انتخاب کلیدهای صفحه قبل از load سطرهای محاسباتی                       | `repository.py`                             | ایدهٔ کارایی مفید؛ این روش هنوز OFFSET دارد و keyset pagination نیست؛ نیازمند اندازه‌گیری Oracle واقعی است |
| سقف page=10,000، pageSize=200، filter=20، group=3 و group-count=500 در قرارداد Sales   | `query.py`                                  | limits مقصد صریح و هماهنگ بمانند؛ لزوماً همین اعداد برای Ticketing مناسب نیستند                            |
| وضعیت‌ها و transitionهای مجاز روی سرور، hold و دلیل transition                         | `state.py`، `commands.py`                   | برای ticket workflow/SLA فاز دوم؛ وضعیت قدیمی در فاز اول فقط map و نمایش داده شود                          |
| command با نسخهٔ الزامی، قفل و 409 برای stale؛ bypass صریح ANY_VERSION                 | `commands.py`                               | الگوی مهم؛ bypass فقط caller تعریف‌شده و با تست، نه fallback نسخهٔ فعلی UI                                 |
| saved view متعلق به user+resource، کنترل مالکیت، نام یکتا و default، نسخه/مهاجرت state | `views.py`                                  | user+workspace+resource در مقصد؛ شناسهٔ provider و schema version نیز در طراحی لحاظ شود                    |
| outbox با claim/outcome جدا، outcome unknown، retry متناسب اثر و requeue انسانی        | `outbox.py`                                 | OBP outbox فعلاً موجود؛ semantics اثرهای بیرونی مقایسه و تست شود؛ exactly-once تضمین‌شده نیست              |
| GuardedGateway با read/write مستقل، allowlist و SUPPRESSED                             | `guard.py`                                  | برای adapter قدیمی فقط read؛ حتی فعال‌شدن یک checkbox نباید write قدیمی را ممکن کند                        |
| job با advisory lock، single flight، scope، heartbeat، stale closure و Run now         | `jobs.py`                                   | الگو برای sync/report/import؛ قفل advisory وابسته به PostgreSQL است و DB-agnostic فرض نشود                 |
| pipeline با یک تراکنش برای هر unit و گزارش نتیجهٔ واحدها                               | `pipeline.py`                               | مناسب sync/migration دسته‌ای؛ partial failure باید قابل مشاهده و تکرار کنترل‌شده باشد                      |
| registry و gateway real/fake در composition root                                       | `registry.py`، `container.py`               | هم‌راستا با provider strategy مقصد؛ runtime plugin manager لازم نیست                                       |
| settings typed، validation و cache کوتاه‌مدت و SettingsGroup                           | `settings_registry.py`، `settings_group.py` | با settings موجود OBP یکپارچه شود؛ تنظیمات اتصال و secret جدا بمانند                                       |
| Quantity/Money با Decimal، بدون float و بدون جمع ارزهای متفاوت                         | `values.py`                                 | کیفیت الگو حفظ شود؛ بخش مالی در دامنهٔ فعلی هسته قرار نمی‌گیرد                                             |
| خطای BusinessError و correlation id برای 500                                           | `errors.py`                                 | با ProblemDetails مقصد نگاشت شود؛ جزئیات داخلی و SQL وارد UI نشود                                          |

## همهٔ نواحی کسب‌وکار Sales و ایدهٔ قابل استفاده

این جدول پوشش همهٔ ۱۹ مسیر ثبت‌شده در `sales/src/app/routes.tsx` را نشان می‌دهد. وجود یک مسیر به‌تنهایی نشان‌دهندهٔ تأیید همهٔ رفتارهای عملیاتی آن نیست؛ کد صفحه، client و سرویس متناظر نیز برای استخراج الگو مرور شدند.

| مسیر                    | قابلیت‌های مشاهده‌شده                                                                 | کاربرد برای Ticketing                                                           |
| ----------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `/home`                 | شمارنده‌های قابل کلیک، نیازمند اقدام انسانی، آخرین اجراها و health                    | کارت داشبورد باید دقیقاً query همان فهرست را باز کند و count متناظر داشته باشد  |
| `/orders`               | نماها، draft، hold/release/cancel با دلیل، خطوط، shipments، invoice، اسناد و activity | الگوی جزئیات رکورد، timeline، command و فرم؛ قواعد فروش منتقل نشوند             |
| `/documents`            | ثبت فایل و bytes اصلی، پیوند به رکوردها، raw download، read-again/ignore/send-again   | provenance و اسناد مرتبط، بعداً attachment/import؛ بدون تغییر DB قدیمی          |
| `/runs`                 | فهرست اجرا، log مرتبط، pass report، run-now و دنبال‌کردن نتیجه                        | job monitor مشترک و وضعیت import/sync/report                                    |
| `/lots`                 | ردیابی lot و ارجاع به shipment/order و خروجی                                          | الگوی traceability؛ دامنهٔ lot وارد هسته نشود                                   |
| `/shadow`               | مقایسهٔ نتیجهٔ قدیم/جدید، diff، خروجی فرضی و ثبت اختلاف مورد انتظار با دلیل           | الگوی بسیار مناسب reconciliation هنگام مهاجرت فاز دوم                           |
| `/deliveries`           | تأیید تک‌موردی/گروهی، تاریخ اختیاری و نتایج عملیات                                    | الگوی bulk action و گزارش نتیجهٔ هر رکورد؛ تغییر تیکت صرفاً در فاز دوم          |
| `/invoices`             | فرم versioned، خطوط، کنترل علت تغییر قیمت، send/release/return و PDF                  | الگوی فرم و history؛ منطق صورتحساب خارج از دامنه                                |
| `/transfers`            | draft/edit/ready/cancel/resend، version، رسید و discrepancy و PDF                     | الگوی lifecycle و idempotent command برای آینده                                 |
| `/health`               | آمادگی اتصال، checkها، scheduler و لینک از هشدار به رکوردهای مربوط                    | صفحهٔ سلامت provider، آخرین sync و job؛ فقط بررسی‌های واقعی و قابل اقدام        |
| `/notifications`        | تاریخچهٔ event/channel/recipient/delivery                                             | تکمیل history و retry کنترل‌شدهٔ اعلان‌های موجود OBP                            |
| `/config/partners`      | CRUD، schema، read-only بدون config permission و history                              | الگوی دادهٔ مرجع؛ partner entity برای تیکت نیاز نیست                            |
| `/config/connections`   | Read/Write مستقل، checklist، health، test/run-now، schedule و history                 | provider settings و read-only capability؛ client/secret و SQL در UI قرار نگیرند |
| `/config/items`         | item master، units، title/barcode mapping و validation                                | نمونهٔ فرم پیچیده؛ قواعد محصول/واحد خارج از هسته                                |
| `/config/partner-codes` | mapping کد خارجی/داخلی                                                                | ایدهٔ mapping قابل ردگیری هنگام مهاجرت ticket identifiers                       |
| `/config/dc-routing`    | routing مبتنی بر mapping و lookup                                                     | ایدهٔ rule configuration؛ routing فروش منتقل نشود                               |
| `/config/warehouses`    | CRUD مرجع و history                                                                   | نمونهٔ resource مرجع؛ انبار فعال نمی‌شود                                        |
| `/config/carriers`      | پیکربندی carrier و tracking link                                                      | الگوی link template با کنترل ورودی؛ دامنهٔ حمل لازم نیست                        |
| `/config/notifications` | rule رخداد، گیرندگان، کانال، تست و audit                                              | ادغام با notification abstraction موجود؛ ساخت سرویس دوم لازم نیست               |

## پوسته، ابزارها و مهاجرت

- `packages/shell/src/tab/`: تب‌های صفحه با نگه‌داری component state، همگام‌سازی router، close/reorder/back و dirty state. store عمداً persistence ندارد؛ حفظ تب در همان جلسه با بازسازی همهٔ تب‌ها پس از reload یکی نیست. انتقال این رفتار می‌تواند بعد از تثبیت فهرست و RecordSheet انجام شود.
- `packages/shell/src/assistant/`: کامپوننت Assistant در shell وجود دارد، اما در AppLayout فعلی Sales فعال نشده است. این به معنی وجود دستیار AI آمادهٔ Ticketing یا backend آن نیست.
- `sales-api/app/scripts/`: ۱۶ فایل شامل base و `__init__` برای import/history/backfill/reconcile/redaction و عملیات ویژهٔ فروش. `base.py` الگوی dry-run پیش‌فرض، `--apply` صریح و خروجی خلاصهٔ بدون SQL/مقادیر حساس دارد. الگو برای مهاجرت مناسب است؛ خود scriptهای Zoho/Shopify روی DB تیکت اجرا نمی‌شوند.
- `app/integrations/`: gatewayهای SFTP، SMTP، Shopify و shared tasks/users همراه fake/guard. قرارداد gateway مفید است؛ وابستگی مستقیم به جدول مشترک EPMS به پروژهٔ مستقل منتقل نمی‌شود.
- دانلودهای Sales علاوه بر CSV شامل PDF و packet ZIP اختصاصی سفارش‌اند (`features/orders/ordersApi.ts`). این قالب‌ها خروجی عمومی آماده برای هر resource نیستند. در Ticketing فعلاً فقط CSV تیکت پیاده شده است؛ PDF چندزبانه نیازمند تکمیل مستقل است.
- تاریخچهٔ فایل‌ها و shadow mode، mapping شناسه، dry-run و مقایسهٔ تعداد/خروجی‌ها ایده‌های اولویت‌دار مهاجرت‌اند. تغییر مرجع داده یا dual-write تصمیم جدا می‌خواهد.

## موارد حساس و بهبودهای مشخص پیش از انتقال

۱. **حفاظت از نسخهٔ شروع ویرایش سفارش دستی کامل نیست.** `sales/src/features/orders/ManualOrderForm.tsx:76` به MasterDetailForm، `version={draft?.version}` نمی‌دهد و در callback خط ۱۰۰ از `draft.version` جاری استفاده می‌کند. اگر draft در پس‌زمینه refresh شود و ورودی کاربر dirty باشد، نسخهٔ تازه همراه ورودی قدیمی ارسال می‌شود؛ خطر بازنویسی تغییر کاربر دیگر وجود دارد. مسیر transfer/invoice از `edit.version` استفاده می‌کند. پیش از استفاده به‌عنوان نمونه باید تست و اصلاح شود؛ این مورد در مرور حاضر در UniOps تغییر نکرد و سناریوی مرورگری هم‌زمانی روی سرور اجرا نشد.

۲. **رفتار ماندن MasterDetailForm پس از ذخیره با SchemaForm برابر نیست.** `patterns/MasterDetailForm.tsx` نتیجهٔ handler را adopt/reset نمی‌کند، در حالی که SchemaForm این رفتار را دارد. callerهای invoice/transfer فعلی پس از ذخیره از فرم خارج می‌شوند؛ بنابراین این نکته فعلاً محدودیت قرارداد reusable است، نه اثبات خرابی این مسیرهای فعلی. برای فرم دائماً باز، تست دو ذخیرهٔ متوالی لازم است.

۳. **شناسهٔ عددی و cache key فقط بر اساس resource کپی نشود.** `ListPage<T extends { id: number }>`، `ResourceClient.get(id: number)` و `resource/queryKeys.ts` با source ticketهای opaque و کش تفکیک‌شدهٔ user/workspace مقصد سازگار نیستند. full reload خروج Sales مانع بعضی حالت‌های نشست می‌شود؛ این گزارش ادعای نشت مشاهده‌شده در Sales ندارد. مقصد باید جداسازی فعلی cache و placeholder را حفظ کند.

۴. **رندر و polling خام مبدأ جای نسخهٔ اصلاح‌شدهٔ مقصد را نگیرد.** `primitives/DataTable.tsx:374` renderer تابعی را مستقیم صدا می‌زند؛ مقصد از flexRender و ستون‌های پایدار استفاده می‌کند. loop خودکار در `patterns/useRefresh.ts:156` بعد از await بدون stopped guard دوباره timer می‌سازد؛ cleanup فقط timer فعلی را پاک می‌کند، پس تغییر interval/unmount در جریان درخواست می‌تواند polling را دوباره فعال کند. مقصد برای این حالت تست دارد.

۵. **تم و تنظیمات محیطی متفاوت‌اند.** UI مبدأ صریحاً light-only است؛ classes آن باید به semantic token مقصد نگاشت شوند. auth فعلی Sales به Portal و localStorage وابسته است؛ auth/cookie و permission backend پروژهٔ مستقل حفظ می‌شود. پیشنهاد انتقال، تغییر سامانهٔ login نیست.

۶. **invalidation سراسری و یک bundle بزرگ عیناً منتقل نشود.** `sales/src/App.tsx` هر mutation موفق را به invalidate کل query cache وصل کرده و `app/routes.tsx` صفحه‌ها را static import می‌کند. build این محیط یک JS اصلی حدود 1,756.35 kB و gzip حدود 494.46 kB تولید کرد و هشدار chunk داد. در مقصد lazy loading و invalidation مرتبط با resource حفظ/تکمیل شود؛ این اندازه، معیار زمان بارگذاری production نیست.

۷. **نوشتهٔ یادداشت فعلی Ticketing محافظت خروج ندارد.** `src/app/src/features/ticketing/components/TicketDetailSheet.tsx` با Escape/close بدون guard بسته می‌شود و state متن از بین می‌رود. انتقال unsaved scope همین حالا ارزش دارد؛ ربطی به مجوز نوشتن در Oracle ندارد.

۸. **معماری Python فعلی چنددیتابیسی آماده نیست.** JSONB، PostgreSQL-specific index و advisory lock در زیرساخت مبدأ وجود دارد. platform DB مقصد PostgreSQL می‌ماند؛ Oracle و دیگر دیتابیس‌ها adapter خارجی مستقل خواهند داشت. یک connection string همهٔ وابستگی‌ها را قابل تعویض نمی‌کند.

## ترتیب پیشنهادی اجرا و معیار پذیرش

این برنامه پیشنهاد مرور است و در این تغییر پیاده‌سازی نشده است.

| مرحله      | محدوده                                                                                             | معیار پذیرش                                                                                                                     |
| ---------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| ۱          | NoticeScope/TableStatusBar، حفاظت یادداشت ذخیره‌نشده، cells/formatters و مرز معماری مشترک          | خطا/retry و پیام تکراری یک‌جا؛ Escape و تغییر تب متن را بی‌اجازه حذف نکند؛ theme/keyboard/360px موفق                            |
| ۲          | UserView backend و picker/layout persistence، با query فعلی تیکت                                   | مالکیت user/workspace/resource، default و rename/delete و conflict؛ کاربر دوم view کاربر اول را نبیند؛ اولین fetch با view صحیح |
| ۳          | QuerySpec/metadata، advanced search، چند sort و group counts                                       | DTO و operator whitelist، قرارداد UI/API، تاریخ/null/multivalue، count همهٔ نتایج؛ source همچنان read-only                      |
| ۴          | ListPage/RecordSheet عمومی، prev/next، facts/actions/tabs و refresh detail                         | deep link و Back و حفظ پارامترها؛ ورودی dirty حفظ شود؛ query scope قدیمی feedback ندهد؛ mobile/dark/accessibility               |
| ۵          | تب‌های نگه‌دارندهٔ state و health/job monitor                                                      | سقف نگه‌داری صفحات و polling تب‌های غیرفعال تعریف شود؛ ابزار task/health با مجوز صحیح                                           |
| ۶؛ فاز دوم | فرم‌های native typed، optimistic concurrency، workflow/SLA، attachments و migration/reconciliation | هیچ lost update؛ write+audit+outbox اتمی؛ dry-run، mapping، مقایسه، rollback و پذیرش قبل از cutover                             |

پیشنهاد شروع: مرحلهٔ ۱ و سپس نماهای شخصی. این دو بهبود در تجربهٔ روزمره قابل مشاهده‌اند و به اتصال واقعی Oracle یا ساخت تیکت native وابسته نیستند. ادغام حجیم کل Sales در یک مرحله پیشنهاد نمی‌شود.

## شواهد اعتبارسنجی و حدود آن

- `npm run typecheck`: موفق، بدون تغییر سورس.
- `npm run lint`: صفر error؛ یک warning از `react-hooks/incompatible-library` روی useReactTable.
- اجرای عادی `npm test` با Node `v26.13.1` در این محیط: ۳۷۶ موفق و ۱۰ ناموفق در ۴ فایل، به علت localStorage داخلی Node که بدون فایل backing در دسترس نبود.
- اجرای مجدد بدون تغییر کد، با `NODE_OPTIONS=--no-experimental-webstorage npm test`: **۳۸۶ تست در ۶۲ فایل موفق**. این تنظیم فقط روی process تست اعمال شد؛ config/نسخهٔ Node پروژه عوض نشد. نسخهٔ Node محیط توسعه/CI باید برای تکرارپذیری تثبیت شود.
- Vite production build با `--outDir /tmp/uniops-sales-review-dist --emptyOutDir`: موفق، با هشدار اندازهٔ bundle بالا. Typecheck جداگانه اجرا شد؛ build در پوشهٔ موقت بود.
- پنج تابع کنترل وابستگی `sales-api/tests/platform/test_one_way_dependency.py` مستقیم با runpy و فقط stdlib اجرا شدند: هر پنج موفق. اجرای مستقیم، fixtureهای DB و pytest را load نمی‌کند.
- تست‌های backend متصل به DB اجرا نشدند. `sales-api/tests/conftest.py` نیاز به container و DB موقت با نام `_test` و reset schema دارد؛ env اصلی و DBهای واقعی برای این مرور استفاده نشدند.
- browser acceptance تازه برای Sales و بررسی عملی SFTP/SMTP/Shopify/Oracle انجام نشد. سبز بودن unit testها همهٔ رفتارهای واقعی این اتصال‌ها یا نبود همهٔ اشکالات را ثابت نمی‌کند.
- در این نوبت فقط مستندات Ticketing تغییر می‌کند؛ هیچ قابلیت جدول‌های پیشنهادی به‌اشتباه پیاده‌شده تلقی نمی‌شود.

## دامنهٔ فهرست‌برداری

- `sales/src/platform-ui`: ۱۰۹ فایل TS/TSX غیرتست، شامل entry/test helper؛ ۳۵ فایل تست. زیرشاخه‌های primitives، resource، patterns و lib فهرست و قراردادهای اصلی بررسی شدند.
- `sales/src/features`: ۸۵ فایل غیرتست و ۲۲ فایل تست؛ تمام نواحی orders/lots/transfers/configuration/operations/health/invoices/shadow/common در فهرست لحاظ شدند.
- `sales-api/app`: ۱۶۳ فایل Python؛ platform، API routes، service declarations، domain/integration symbols و scriptها فهرست شدند؛ مسیرهای حساس query/UoW/auth/version/outbox/views به‌صورت مستقیم بررسی شدند.
- `sales-api/tests`: ۸۴ فایل `test_*.py` به‌علاوهٔ fixture/helper؛ وجود تست به‌تنهایی به معنی اجرا در این مرور نیست.
- `packages/shell/src`: ۳۱ فایل غیرتست و ۱۳ فایل تست برای tab/UI/assistant؛ قابلیت پوسته به‌عنوان وابستگی Sales بررسی شد، نه به‌عنوان همهٔ امکانات UniOps.
- docs طراحی و READMEها با کد تطبیق داده شدند. برای مثال بعضی READMEهای feature هنوز متن مربوط به فاز اولیه دارند؛ وضعیت گزارش از کد فعلی استخراج شده است.
