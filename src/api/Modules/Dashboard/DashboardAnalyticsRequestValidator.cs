using TicketingPlatform.Api.Modules.Forms;

namespace TicketingPlatform.Api.Modules.Dashboard;

public static class DashboardAnalyticsRequestValidator
{
    public static DashboardAnalyticsValidationResult Validate(FormSchemaDefinition schema, DashboardAnalyticsRequest? request)
    {
        var errors = new List<DashboardAnalyticsValidationError>();

        if (request is null)
        {
            errors.Add(new DashboardAnalyticsValidationError("request", "dashboard.analytics.request.required", "Dashboard analytics request is required."));
            return new DashboardAnalyticsValidationResult(errors);
        }

        if (request.Source is null || request.Source.FormId == Guid.Empty)
        {
            errors.Add(new DashboardAnalyticsValidationError("source.formId", "dashboard.analytics.source.form_required", "Source form is required."));
        }

        var fieldsById = FormReportableFieldMetadata.GetReportableFieldsById(schema);
        var widgetType = Normalize(request.WidgetType);
        var metricType = Normalize(request.Metric?.Type);
        var limit = request.Limit ?? 10;

        if (!DashboardAnalyticsWidgetTypes.Supported.Contains(widgetType))
        {
            errors.Add(new DashboardAnalyticsValidationError("widgetType", "dashboard.analytics.widget_type.unsupported", "Choose a supported dashboard analytics widget type."));
        }

        if (!DashboardAnalyticsMetricTypes.Supported.Contains(metricType))
        {
            errors.Add(new DashboardAnalyticsValidationError("metric.type", "dashboard.analytics.metric.unsupported", "Choose a supported dashboard analytics metric."));
        }

        if (limit is < 1 or > 50)
        {
            errors.Add(new DashboardAnalyticsValidationError("limit", "dashboard.analytics.limit.range", "Limit must be between 1 and 50."));
        }

        if (!DashboardDateGranularities.Supported.Contains(Normalize(request.DateGranularity)))
        {
            errors.Add(new DashboardAnalyticsValidationError("dateGranularity", "dashboard.analytics.date.granularity_invalid", "Choose day, week, month, quarter, or year for date grouping."));
        }
        if (!DashboardEmptyPeriodBehaviors.Supported.Contains(Normalize(request.EmptyPeriodBehavior)))
        {
            errors.Add(new DashboardAnalyticsValidationError("emptyPeriodBehavior", "dashboard.analytics.date.empty_period_behavior_invalid", "Choose omit, zero, or gap for empty trend periods."));
        }
        if (!DashboardNullValueBehaviors.Supported.Contains(Normalize(request.NullValueBehavior)))
        {
            errors.Add(new DashboardAnalyticsValidationError("nullValueBehavior", "dashboard.analytics.metric.null_value_behavior_invalid", "Choose ignore or zero for null numeric values."));
        }

        ValidateMetricField(request, fieldsById, errors);
        ValidateWidgetFields(request, fieldsById, errors);
        errors.AddRange(ValidateFilterValues(schema, request.Filters).Errors);
        var seriesValidation = ChartWidgetConfigValidator.Validate(schema, new ChartWidgetConfigDefinition(
            request.WidgetType switch { "summary" => ChartWidgetTypes.NumberCard, "breakdown" => ChartWidgetTypes.ChoiceBreakdown, "trend" => ChartWidgetTypes.DateTrend, "table" => ChartWidgetTypes.Table, _ => request.WidgetType },
            new ChartMetricDefinition(request.Metric?.Type ?? string.Empty, request.Metric?.FieldId),
            request.GroupByFieldId, request.DateFieldId, request.Columns, request.Limit, request.Source?.ReportId, request.Series, KpiComparison: request.KpiComparison, DateGranularity: request.DateGranularity, EmptyPeriodBehavior: request.EmptyPeriodBehavior, NullValueBehavior: request.NullValueBehavior));
        foreach (var error in seriesValidation.Errors.Where(error => error.Path.StartsWith("series", StringComparison.Ordinal) || error.Path.StartsWith("kpiComparison", StringComparison.Ordinal)))
        {
            errors.Add(new DashboardAnalyticsValidationError(error.Path, error.Code.Replace("chart.", "dashboard.analytics.", StringComparison.Ordinal), error.Message));
        }

        return new DashboardAnalyticsValidationResult(errors);
    }

    public static DashboardAnalyticsValidationResult ValidateFilterValues(FormSchemaDefinition schema, IReadOnlyList<DashboardAnalyticsFilterDefinition>? filters, string pathPrefix = "filters")
    {
        var errors = new List<DashboardAnalyticsValidationError>();
        var fieldsById = FormReportableFieldMetadata.GetReportableFieldsById(schema);
        if ((filters?.Count ?? 0) > 16) errors.Add(new(pathPrefix, "dashboard.analytics.filters.limit", "A dashboard request supports at most 16 combined filters."));
        foreach (var item in (filters ?? Array.Empty<DashboardAnalyticsFilterDefinition>()).Select((filter, index) => (filter, index)))
        {
            var path = $"{pathPrefix}[{item.index}]";
            var fieldId = NormalizeOptional(item.filter.FieldId);
            if (fieldId is null || !fieldsById.TryGetValue(fieldId, out var field) || !field.Filterable) { errors.Add(new($"{path}.fieldId", "dashboard.analytics.filter.field_invalid", "Filter field must be reportable and filterable.")); continue; }
            var values = item.filter.Values ?? Array.Empty<string>();
            if (values.Count > 20 || values.Any(value => value.Length > 100)) errors.Add(new($"{path}.values", "dashboard.analytics.filter.values_invalid", "Filter values are limited to 20 values of 100 characters each."));
            if ((!string.IsNullOrWhiteSpace(item.filter.Start) || !string.IsNullOrWhiteSpace(item.filter.End)) && field.Type is not (FormFieldTypes.Date or FormFieldTypes.Datetime)) errors.Add(new(path, "dashboard.analytics.filter.date_field_invalid", "Date bounds require a date or datetime field."));
            if ((!string.IsNullOrWhiteSpace(item.filter.Start) && !DateTimeOffset.TryParse(item.filter.Start, out _)) || (!string.IsNullOrWhiteSpace(item.filter.End) && !DateTimeOffset.TryParse(item.filter.End, out _))) errors.Add(new(path, "dashboard.analytics.filter.date_invalid", "Date filter bounds must be valid dates."));
        }
        return new DashboardAnalyticsValidationResult(errors);
    }

    private static void ValidateMetricField(
        DashboardAnalyticsRequest request,
        IReadOnlyDictionary<string, ReportableFieldMetadata> fieldsById,
        ICollection<DashboardAnalyticsValidationError> errors)
    {
        var metricType = Normalize(request.Metric?.Type);
        var fieldId = NormalizeOptional(request.Metric?.FieldId);

        if (metricType == DashboardAnalyticsMetricTypes.Count)
        {
            return;
        }

        if (fieldId is null)
        {
            errors.Add(new DashboardAnalyticsValidationError("metric.fieldId", "dashboard.analytics.metric.field_required", "Sum and average metrics require a numeric field."));
            return;
        }

        if (!fieldsById.TryGetValue(fieldId, out var field) || !field.SupportsAggregation)
        {
            errors.Add(new DashboardAnalyticsValidationError("metric.fieldId", "dashboard.analytics.metric.field_invalid", "Metric field must be a reportable numeric field."));
        }
    }

    private static void ValidateWidgetFields(
        DashboardAnalyticsRequest request,
        IReadOnlyDictionary<string, ReportableFieldMetadata> fieldsById,
        ICollection<DashboardAnalyticsValidationError> errors)
    {
        switch (Normalize(request.WidgetType))
        {
            case DashboardAnalyticsWidgetTypes.Breakdown:
                ValidateGroupField(request.GroupByFieldId, fieldsById, errors);
                break;
            case DashboardAnalyticsWidgetTypes.Trend:
                ValidateDateField(request.DateFieldId, fieldsById, errors);
                break;
            case DashboardAnalyticsWidgetTypes.Table:
                ValidateColumns(request.Columns, fieldsById, errors);
                break;
        }
    }

    private static void ValidateGroupField(
        string? fieldId,
        IReadOnlyDictionary<string, ReportableFieldMetadata> fieldsById,
        ICollection<DashboardAnalyticsValidationError> errors)
    {
        var normalized = NormalizeOptional(fieldId);

        if (normalized is null)
        {
            errors.Add(new DashboardAnalyticsValidationError("groupByFieldId", "dashboard.analytics.group.field_required", "Breakdown widgets require a grouping field."));
            return;
        }

        if (!fieldsById.TryGetValue(normalized, out var field) || !field.SupportsChoiceGrouping)
        {
            errors.Add(new DashboardAnalyticsValidationError("groupByFieldId", "dashboard.analytics.group.field_invalid", "Grouping field must be a status or choice field."));
        }
    }

    private static void ValidateDateField(
        string? fieldId,
        IReadOnlyDictionary<string, ReportableFieldMetadata> fieldsById,
        ICollection<DashboardAnalyticsValidationError> errors)
    {
        var normalized = NormalizeOptional(fieldId);

        if (normalized is null)
        {
            errors.Add(new DashboardAnalyticsValidationError("dateFieldId", "dashboard.analytics.date.field_required", "Trend widgets require a date field."));
            return;
        }

        if (!fieldsById.TryGetValue(normalized, out var field) || field.Type is not (FormFieldTypes.Date or FormFieldTypes.Datetime))
        {
            errors.Add(new DashboardAnalyticsValidationError("dateFieldId", "dashboard.analytics.date.field_invalid", "Trend field must be a date field."));
        }
    }

    private static void ValidateColumns(
        IReadOnlyList<string>? columns,
        IReadOnlyDictionary<string, ReportableFieldMetadata> fieldsById,
        ICollection<DashboardAnalyticsValidationError> errors)
    {
        foreach (var fieldId in columns ?? Array.Empty<string>())
        {
            if (!fieldsById.ContainsKey(fieldId.Trim()))
            {
                errors.Add(new DashboardAnalyticsValidationError("columns", "dashboard.analytics.columns.field_invalid", "Table columns must use reportable fields."));
            }
        }
    }

    private static string Normalize(string? value)
    {
        return value?.Trim() ?? string.Empty;
    }

    private static string? NormalizeOptional(string? value)
    {
        var normalized = value?.Trim();
        return string.IsNullOrWhiteSpace(normalized) ? null : normalized;
    }
}
