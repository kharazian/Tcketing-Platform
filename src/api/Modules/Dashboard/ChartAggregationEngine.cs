using System.Globalization;
using System.Text.Json;
using TicketingPlatform.Api.Domain.Entities;
using TicketingPlatform.Api.Modules.Forms;
using TicketingPlatform.Api.Modules.Reports;

namespace TicketingPlatform.Api.Modules.Dashboard;

public static class ChartAggregationEngine
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public static ChartWidgetPreviewDto Execute(
        Guid formId,
        string formName,
        ChartWidgetConfigDefinition config,
        FormSchemaDefinition schema,
        IReadOnlyCollection<FormRecord> records,
        ListReportConfigDefinition? sourceReportConfig = null,
        IReadOnlySet<string>? hiddenFieldIds = null,
        IReadOnlyList<DashboardAnalyticsFilterDefinition>? dashboardFilters = null,
        ChartDateGroupingContext? dateGroupingContext = null)
    {
        var fieldsById = FormReportableFieldMetadata.GetReportableFieldsById(schema)
            .Where(pair => hiddenFieldIds is null || !hiddenFieldIds.Contains(pair.Key))
            .ToDictionary(pair => pair.Key, pair => pair.Value, StringComparer.Ordinal);
        var normalizedConfig = NormalizeConfig(config);
        var preparedRecords = records
            .Select(record => new PreparedChartRecord(record, DeserializeValues(record.ValuesJson)))
            .Where(record => MatchesSourceReportFilters(record, sourceReportConfig))
            .Where(record => MatchesDashboardFilters(record, MergeFilters(normalizedConfig.FixedFilters, dashboardFilters)))
            .ToArray();

        return normalizedConfig.WidgetType switch
        {
            ChartWidgetTypes.NumberCard => ToSeriesPreview(formId, formName, normalizedConfig, preparedRecords, [ToPoint("value", GetMetricLabel(normalizedConfig, fieldsById), Aggregate(preparedRecords, normalizedConfig.Metric, normalizedConfig.NullValueBehavior))]),
            ChartWidgetTypes.BarChart or ChartWidgetTypes.ChoiceBreakdown => ToSeriesPreview(formId, formName, normalizedConfig, preparedRecords, BuildGroupedSeries(preparedRecords, normalizedConfig, fieldsById)),
            ChartWidgetTypes.DateTrend => ToSeriesPreview(formId, formName, normalizedConfig, preparedRecords, BuildDateTrendSeries(preparedRecords, normalizedConfig, fieldsById, dateGroupingContext)),
            ChartWidgetTypes.Table => ToTablePreview(formId, formName, normalizedConfig, preparedRecords, fieldsById),
            _ => ToSeriesPreview(formId, formName, normalizedConfig, preparedRecords, Array.Empty<ChartSeriesPointDto>())
        };
    }

    private static bool MatchesDashboardFilters(PreparedChartRecord record, IReadOnlyList<DashboardAnalyticsFilterDefinition>? filters)
    {
        return filters is null || filters.All(filter =>
        {
            var value = GetFieldValue(record, filter.FieldId);
            var text = ToSearchText(value);
            if ((filter.Values?.Count ?? 0) > 0 && !filter.Values!.Any(candidate => string.Equals(candidate, text, StringComparison.OrdinalIgnoreCase))) return false;
            var hasDateBounds = !string.IsNullOrWhiteSpace(filter.Start) || !string.IsNullOrWhiteSpace(filter.End);
            var actual = default(DateTime);
            if (hasDateBounds && !TryConvertDateTime(value, out actual)) return false;
            if (!string.IsNullOrWhiteSpace(filter.Start) && DateTimeOffset.TryParse(filter.Start, out var start) && actual < start.Date) return false;
            if (!string.IsNullOrWhiteSpace(filter.End) && DateTimeOffset.TryParse(filter.End, out var end) && actual >= end.Date) return false;
            return true;
        });
    }

    private static IReadOnlyList<DashboardAnalyticsFilterDefinition> MergeFilters(IReadOnlyList<DashboardAnalyticsFilterDefinition>? fixedFilters, IReadOnlyList<DashboardAnalyticsFilterDefinition>? runtimeFilters)
    {
        var fixedValues = fixedFilters ?? Array.Empty<DashboardAnalyticsFilterDefinition>();
        var fixedFieldIds = fixedValues.Select(filter => filter.FieldId).ToHashSet(StringComparer.Ordinal);
        return fixedValues.Concat((runtimeFilters ?? Array.Empty<DashboardAnalyticsFilterDefinition>())
            .Select(NormalizeFilter)
            .Where(filter => !fixedFieldIds.Contains(filter.FieldId))).ToArray();
    }

    private static DashboardAnalyticsFilterDefinition NormalizeFilter(DashboardAnalyticsFilterDefinition filter) => filter with
    {
        FieldId = filter.FieldId.Trim(),
        Values = (filter.Values ?? Array.Empty<string>()).Select(value => value.Trim()).Where(value => value.Length > 0).Distinct(StringComparer.OrdinalIgnoreCase).ToArray(),
        Start = NormalizeOptional(filter.Start),
        End = NormalizeOptional(filter.End)
    };

    private static ChartWidgetConfigDefinition NormalizeConfig(ChartWidgetConfigDefinition config)
    {
        return config with
        {
            WidgetType = config.WidgetType.Trim(),
            Metric = config.Metric is null
                ? new ChartMetricDefinition(ChartMetricTypes.Count)
                : new ChartMetricDefinition(config.Metric.Type.Trim(), NormalizeOptional(config.Metric.FieldId)),
            GroupByFieldId = NormalizeOptional(config.GroupByFieldId),
            DateFieldId = NormalizeOptional(config.DateFieldId),
            DateGranularity = NormalizeOptional(config.DateGranularity) ?? DashboardDateGranularities.Day,
            EmptyPeriodBehavior = NormalizeOptional(config.EmptyPeriodBehavior) ?? DashboardEmptyPeriodBehaviors.Omit,
            NullValueBehavior = NormalizeOptional(config.NullValueBehavior) ?? DashboardNullValueBehaviors.Ignore,
            Columns = (config.Columns ?? Array.Empty<string>())
                .Select(column => column.Trim())
                .Where(column => column.Length > 0)
                .Distinct(StringComparer.Ordinal)
                .ToArray(),
            FixedFilters = (config.FixedFilters ?? Array.Empty<DashboardAnalyticsFilterDefinition>()).Select(NormalizeFilter).ToArray(),
            Limit = Math.Clamp(config.Limit ?? 10, 1, 50)
        };
    }

    private static ChartWidgetPreviewDto ToSeriesPreview(
        Guid formId,
        string formName,
        ChartWidgetConfigDefinition config,
        IReadOnlyCollection<PreparedChartRecord> records,
        IReadOnlyList<ChartSeriesPointDto> series)
    {
        return new ChartWidgetPreviewDto(
            formId,
            formName,
            config.WidgetType,
            config.Metric,
            Array.Empty<ChartTableColumnDto>(),
            series,
            Array.Empty<ChartTableRowDto>(),
            records.LongCount());
    }

    private static ChartWidgetPreviewDto ToTablePreview(
        Guid formId,
        string formName,
        ChartWidgetConfigDefinition config,
        IReadOnlyCollection<PreparedChartRecord> records,
        IReadOnlyDictionary<string, ReportableFieldMetadata> fieldsById)
    {
        var columnIds = GetTableColumnIds(config, fieldsById);
        var columns = columnIds
            .Select(fieldId => fieldsById[fieldId])
            .Select(field => new ChartTableColumnDto(field.Id, field.Label, field.Type, field.Source))
            .ToArray();
        var rows = records
            .OrderByDescending(record => record.Record.CreatedAt)
            .ThenByDescending(record => record.Record.Id)
            .Take(config.Limit ?? 10)
            .Select(record => ToTableRow(record, columnIds, fieldsById))
            .ToArray();

        return new ChartWidgetPreviewDto(
            formId,
            formName,
            config.WidgetType,
            config.Metric,
            columns,
            Array.Empty<ChartSeriesPointDto>(),
            rows,
            records.LongCount());
    }

    private static IReadOnlyList<string> GetTableColumnIds(
        ChartWidgetConfigDefinition config,
        IReadOnlyDictionary<string, ReportableFieldMetadata> fieldsById)
    {
        var requestedColumns = (config.Columns ?? Array.Empty<string>())
            .Where(fieldsById.ContainsKey)
            .ToArray();

        return requestedColumns.Length > 0
            ? requestedColumns
            : fieldsById.Values.Take(5).Select(field => field.Id).ToArray();
    }

    private static ChartTableRowDto ToTableRow(
        PreparedChartRecord record,
        IReadOnlyList<string> columnIds,
        IReadOnlyDictionary<string, ReportableFieldMetadata> fieldsById)
    {
        var cells = columnIds.ToDictionary(
            fieldId => fieldId,
            fieldId =>
            {
                var value = GetFieldValue(record, fieldId);
                var metadata = fieldsById[fieldId];
                return new ChartTableCellDto(ToSerializableValue(value), ToDisplayValue(value, metadata));
            },
            StringComparer.Ordinal);

        return new ChartTableRowDto(record.Record.Id, record.Record.Status, cells, record.Record.CreatedAt);
    }

    private static IReadOnlyList<ChartSeriesPointDto> BuildGroupedSeries(
        IReadOnlyCollection<PreparedChartRecord> records,
        ChartWidgetConfigDefinition config,
        IReadOnlyDictionary<string, ReportableFieldMetadata> fieldsById)
    {
        var fieldId = config.GroupByFieldId ?? string.Empty;
        var metadata = fieldsById[fieldId];

        return records
            .GroupBy(record => ToGroupKey(GetFieldValue(record, fieldId)), StringComparer.Ordinal)
            .Select(group =>
            {
                var result = Aggregate(group, config.Metric, config.NullValueBehavior);
                return ToPoint(group.Key, ToGroupLabel(group.Key, metadata), result);
            })
            .OrderByDescending(point => point.Value)
            .ThenBy(point => point.Label)
            .Take(config.Limit ?? 10)
            .ToArray();
    }

    private static IReadOnlyList<ChartSeriesPointDto> BuildDateTrendSeries(
        IReadOnlyCollection<PreparedChartRecord> records,
        ChartWidgetConfigDefinition config,
        IReadOnlyDictionary<string, ReportableFieldMetadata> fieldsById,
        ChartDateGroupingContext? context)
    {
        var fieldId = config.DateFieldId ?? string.Empty;
        var isDateOnly = fieldsById.TryGetValue(fieldId, out var metadata) && metadata.Type == FormFieldTypes.Date;
        var timeZone = ResolveTimeZone(context?.TimeZoneId);
        var firstDayOfWeek = context?.FirstDayOfWeek is >= 0 and <= 6 ? context.FirstDayOfWeek : 1;

        var datedRecords = records
            .Select(record => new
            {
                Record = record,
                Date = TryConvertLocalDate(GetFieldValue(record, fieldId), isDateOnly, timeZone, out var date) ? date : (DateTime?)null
            })
            .Where(item => item.Date is not null)
            .Select(item => new { item.Record, Bucket = GetBucketStart(item.Date!.Value, config.DateGranularity, firstDayOfWeek) })
            .ToArray();
        if (datedRecords.Length == 0) return Array.Empty<ChartSeriesPointDto>();

        var buckets = datedRecords
            .GroupBy(item => item.Bucket)
            .ToDictionary(group => group.Key, group => Aggregate(group.Select(item => item.Record), config.Metric, config.NullValueBehavior));
        if (config.EmptyPeriodBehavior == DashboardEmptyPeriodBehaviors.Omit)
        {
            return buckets
                .Where(pair => pair.Value.HasValue)
                .OrderBy(pair => pair.Key)
                .TakeLast(config.Limit ?? 10)
                .Select(pair => ToPoint(GetBucketKey(pair.Key, config.DateGranularity), GetBucketLabel(pair.Key, config.DateGranularity), pair.Value))
                .ToArray();
        }

        var firstBucket = buckets.Keys.Min();
        var bucketStarts = new List<DateTime>();
        var bucket = buckets.Keys.Max();
        while (bucket >= firstBucket && bucketStarts.Count < (config.Limit ?? 10))
        {
            bucketStarts.Add(bucket);
            if (bucket == firstBucket) break;
            bucket = AddBucket(bucket, config.DateGranularity, -1);
        }
        bucketStarts.Reverse();
        return bucketStarts.Select(bucket =>
        {
            var result = buckets.GetValueOrDefault(bucket, AggregationResult.Missing);
            return new ChartSeriesPointDto(
                GetBucketKey(bucket, config.DateGranularity),
                GetBucketLabel(bucket, config.DateGranularity),
                result.Value,
                !result.HasValue && config.EmptyPeriodBehavior == DashboardEmptyPeriodBehaviors.Gap);
        }).ToArray();
    }

    private static DateTime AddBucket(DateTime bucket, string granularity, int amount)
    {
        return granularity switch
        {
            DashboardDateGranularities.Week => bucket.AddDays(7 * amount),
            DashboardDateGranularities.Month => bucket.AddMonths(amount),
            DashboardDateGranularities.Quarter => bucket.AddMonths(3 * amount),
            DashboardDateGranularities.Year => bucket.AddYears(amount),
            _ => bucket.AddDays(amount)
        };
    }

    private static DateTime GetBucketStart(DateTime date, string granularity, int firstDayOfWeek)
    {
        return granularity switch
        {
            DashboardDateGranularities.Week => date.AddDays(-((7 + (int)date.DayOfWeek - firstDayOfWeek) % 7)),
            DashboardDateGranularities.Month => new DateTime(date.Year, date.Month, 1),
            DashboardDateGranularities.Quarter => new DateTime(date.Year, ((date.Month - 1) / 3) * 3 + 1, 1),
            DashboardDateGranularities.Year => new DateTime(date.Year, 1, 1),
            _ => date.Date
        };
    }

    private static string GetBucketKey(DateTime start, string granularity)
    {
        return granularity switch
        {
            DashboardDateGranularities.Month => start.ToString("yyyy-MM", CultureInfo.InvariantCulture),
            DashboardDateGranularities.Quarter => $"{start.Year}-Q{(start.Month - 1) / 3 + 1}",
            DashboardDateGranularities.Year => start.ToString("yyyy", CultureInfo.InvariantCulture),
            _ => start.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)
        };
    }

    private static string GetBucketLabel(DateTime start, string granularity)
    {
        return granularity switch
        {
            DashboardDateGranularities.Week => $"Week of {start.ToString("MMM d, yyyy", CultureInfo.InvariantCulture)}",
            DashboardDateGranularities.Month => start.ToString("MMM yyyy", CultureInfo.InvariantCulture),
            DashboardDateGranularities.Quarter => $"Q{(start.Month - 1) / 3 + 1} {start.Year}",
            DashboardDateGranularities.Year => start.ToString("yyyy", CultureInfo.InvariantCulture),
            _ => start.ToString("MMM d", CultureInfo.InvariantCulture)
        };
    }

    private static TimeZoneInfo ResolveTimeZone(string? timeZoneId)
    {
        try { return TimeZoneInfo.FindSystemTimeZoneById(timeZoneId ?? "UTC"); }
        catch (TimeZoneNotFoundException) { return TimeZoneInfo.Utc; }
        catch (InvalidTimeZoneException) { return TimeZoneInfo.Utc; }
    }

    private static bool TryConvertLocalDate(object? value, bool isDateOnly, TimeZoneInfo timeZone, out DateTime date)
    {
        if (isDateOnly && DateTime.TryParse(Convert.ToString(value, CultureInfo.InvariantCulture), CultureInfo.InvariantCulture, DateTimeStyles.None, out var dateOnly))
        {
            date = dateOnly.Date;
            return true;
        }

        if (value is DateTimeOffset offset)
        {
            date = TimeZoneInfo.ConvertTime(offset, timeZone).Date;
            return true;
        }

        if (DateTimeOffset.TryParse(Convert.ToString(value, CultureInfo.InvariantCulture), CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var parsedOffset))
        {
            date = TimeZoneInfo.ConvertTime(parsedOffset, timeZone).Date;
            return true;
        }

        date = default;
        return false;
    }

    private static ChartSeriesPointDto ToPoint(string key, string label, AggregationResult result) => new(key, label, result.Value, !result.HasValue);

    private static AggregationResult Aggregate(IEnumerable<PreparedChartRecord> records, ChartMetricDefinition metric, string nullValueBehavior)
    {
        var materializedRecords = records.ToArray();
        if (metric.Type == ChartMetricTypes.Count) return new AggregationResult(materializedRecords.Length, true);
        var values = materializedRecords
            .Select(record => TryConvertDecimal(GetFieldValue(record, metric.FieldId ?? string.Empty), out var value) ? value : (decimal?)null)
            .ToArray();
        if (nullValueBehavior == DashboardNullValueBehaviors.Zero && materializedRecords.Length > 0)
        {
            var sum = values.Sum(value => value ?? 0m);
            return new AggregationResult(metric.Type == ChartMetricTypes.Average ? sum / materializedRecords.Length : sum, true);
        }
        var presentValues = values.Where(value => value is not null).Select(value => value!.Value).ToArray();
        if (presentValues.Length == 0) return AggregationResult.Missing;
        return new AggregationResult(metric.Type == ChartMetricTypes.Average ? presentValues.Average() : presentValues.Sum(), true);
    }

    private sealed record AggregationResult(decimal Value, bool HasValue)
    {
        public static AggregationResult Missing { get; } = new(0m, false);
    }

    private static bool MatchesSourceReportFilters(PreparedChartRecord record, ListReportConfigDefinition? sourceReportConfig)
    {
        return sourceReportConfig?.Filters is null || sourceReportConfig.Filters.All(filter => MatchesFilter(record, filter));
    }

    private static bool MatchesFilter(PreparedChartRecord record, ListReportFilterDefinition filter)
    {
        var value = GetFieldValue(record, filter.FieldId.Trim());
        var filterValue = NormalizeOptional(filter.Value);

        return filter.Operator.Trim() switch
        {
            ReportFilterOperators.Equal => string.Equals(ToSearchText(value), filterValue, StringComparison.OrdinalIgnoreCase),
            ReportFilterOperators.Contains => filterValue is not null && ToSearchText(value).Contains(filterValue, StringComparison.OrdinalIgnoreCase),
            ReportFilterOperators.IsEmpty => IsEmptyValue(value),
            ReportFilterOperators.IsNotEmpty => !IsEmptyValue(value),
            _ => true
        };
    }

    private static object? GetFieldValue(PreparedChartRecord record, string fieldId)
    {
        return fieldId switch
        {
            ReportableSystemFields.Status => record.Record.Status,
            ReportableSystemFields.CreatedAt => record.Record.CreatedAt,
            ReportableSystemFields.CreatedById => record.Record.CreatedById,
            ReportableSystemFields.UpdatedAt => record.Record.UpdatedAt,
            ReportableSystemFields.UpdatedById => record.Record.UpdatedById,
            ReportableSystemFields.OwnerId => record.Record.OwnerId,
            ReportableSystemFields.DepartmentId => record.Record.DepartmentId,
            _ => record.Values.TryGetValue(fieldId, out var value) ? value : null
        };
    }

    private static IReadOnlyDictionary<string, object?> DeserializeValues(JsonDocument valuesJson)
    {
        var rawValues = JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(valuesJson.RootElement.GetRawText(), JsonOptions)
            ?? new Dictionary<string, JsonElement>();

        return rawValues.ToDictionary(pair => pair.Key, pair => ConvertJsonValue(pair.Value), StringComparer.Ordinal);
    }

    private static object? ConvertJsonValue(JsonElement value)
    {
        return value.ValueKind switch
        {
            JsonValueKind.String => value.GetString(),
            JsonValueKind.Number when value.TryGetInt64(out var longValue) => longValue,
            JsonValueKind.Number when value.TryGetDecimal(out var decimalValue) => decimalValue,
            JsonValueKind.True => true,
            JsonValueKind.False => false,
            JsonValueKind.Null => null,
            JsonValueKind.Undefined => null,
            _ => value.GetRawText()
        };
    }

    private static object? ToSerializableValue(object? value)
    {
        return value switch
        {
            null => null,
            DateTimeOffset dateTime => dateTime.ToString("O", CultureInfo.InvariantCulture),
            Guid guid => guid.ToString(),
            _ => value
        };
    }

    private static string ToDisplayValue(object? value, ReportableFieldMetadata metadata)
    {
        var text = ToSearchText(value);
        var option = metadata.Options.FirstOrDefault(candidate => string.Equals(candidate.Value, text, StringComparison.Ordinal));

        if (option is not null)
        {
            return option.Label;
        }

        if (metadata.Id == ReportableSystemFields.Status && !string.IsNullOrWhiteSpace(text))
        {
            return ToTitle(text);
        }

        return value switch
        {
            null => string.Empty,
            DateTimeOffset dateTime => dateTime.ToString("u", CultureInfo.InvariantCulture),
            Guid guid => guid.ToString(),
            bool boolean => boolean ? "Yes" : "No",
            _ => text
        };
    }

    private static string ToGroupKey(object? value)
    {
        return ToSearchText(value).Trim();
    }

    private static string ToGroupLabel(string key, ReportableFieldMetadata metadata)
    {
        if (string.IsNullOrWhiteSpace(key))
        {
            return "(blank)";
        }

        var option = metadata.Options.FirstOrDefault(candidate => string.Equals(candidate.Value, key, StringComparison.Ordinal));

        if (option is not null)
        {
            return option.Label;
        }

        return metadata.Id == ReportableSystemFields.Status ? ToTitle(key) : key;
    }

    private static string GetMetricLabel(ChartWidgetConfigDefinition config, IReadOnlyDictionary<string, ReportableFieldMetadata> fieldsById)
    {
        if (config.Metric.Type == ChartMetricTypes.Count)
        {
            return "Records";
        }

        return config.Metric.FieldId is not null && fieldsById.TryGetValue(config.Metric.FieldId, out var field)
            ? field.Label
            : "Value";
    }

    private static string ToSearchText(object? value)
    {
        return value switch
        {
            null => string.Empty,
            DateTimeOffset dateTime => dateTime.ToString("O", CultureInfo.InvariantCulture),
            Guid guid => guid.ToString(),
            _ => Convert.ToString(value, CultureInfo.InvariantCulture) ?? string.Empty
        };
    }

    private static bool IsEmptyValue(object? value)
    {
        return value is null || value is string text && string.IsNullOrWhiteSpace(text);
    }

    private static bool TryConvertDecimal(object? value, out decimal number)
    {
        switch (value)
        {
            case decimal decimalValue:
                number = decimalValue;
                return true;
            case int intValue:
                number = intValue;
                return true;
            case long longValue:
                number = longValue;
                return true;
            case double doubleValue:
                number = Convert.ToDecimal(doubleValue, CultureInfo.InvariantCulture);
                return true;
            case string text when decimal.TryParse(text, NumberStyles.Number, CultureInfo.InvariantCulture, out var parsed):
                number = parsed;
                return true;
            default:
                number = 0;
                return false;
        }
    }

    private static bool TryConvertDateTime(object? value, out DateTime dateTime)
    {
        switch (value)
        {
            case DateTimeOffset dateTimeOffset:
                dateTime = dateTimeOffset.UtcDateTime;
                return true;
            case DateTime dateTimeValue:
                dateTime = dateTimeValue;
                return true;
            case string text when DateTime.TryParse(text, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var parsed):
                dateTime = parsed;
                return true;
            default:
                dateTime = default;
                return false;
        }
    }

    private static string? NormalizeOptional(string? value)
    {
        var normalized = value?.Trim();
        return string.IsNullOrWhiteSpace(normalized) ? null : normalized;
    }

    private static string ToTitle(string value)
    {
        var words = value.Replace('_', ' ').Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        return words.Length == 0
            ? value
            : string.Join(" ", words.Select(word => string.Concat(char.ToUpperInvariant(word[0]).ToString(), word[1..].ToLowerInvariant())));
    }

    private sealed record PreparedChartRecord(FormRecord Record, IReadOnlyDictionary<string, object?> Values);
}
