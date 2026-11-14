using System.Security.Claims;
using System.Globalization;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TicketingPlatform.Api.Domain.Entities;
using TicketingPlatform.Api.Infrastructure.Persistence;
using TicketingPlatform.Api.Modules.Forms;
using TicketingPlatform.Api.Modules.Identity;
using TicketingPlatform.Api.Modules.Reports;
using TicketingPlatform.Api.Modules.Workspaces;

namespace TicketingPlatform.Api.Modules.Dashboard;

public sealed class DashboardAnalyticsService
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
    private readonly TicketingPlatformDbContext dbContext;

    public DashboardAnalyticsService(TicketingPlatformDbContext dbContext)
    {
        this.dbContext = dbContext;
    }

    public async Task<DashboardAnalyticsResponse> RunAsync(
        ClaimsPrincipal principal,
        DashboardAnalyticsRequest request,
        PermissionService permissionService,
        CancellationToken cancellationToken)
    {
        EnsureSourceRequest(request);
        var formId = request.Source.FormId;

        var form = await dbContext.Forms
            .AsNoTracking()
            .Include(candidate => candidate.CurrentVersion)
            .FirstOrDefaultAsync(candidate => candidate.Id == formId && !candidate.IsDeleted, cancellationToken);

        if (form is null)
        {
            throw new DashboardAnalyticsException(StatusCodes.Status404NotFound, "Source form was not found.");
        }

        if (!await permissionService.CanAccessFormAsync(principal, formId, PlatformPermissions.Form.View, cancellationToken))
        {
            throw new DashboardAnalyticsException(StatusCodes.Status403Forbidden, "Source form access was denied.");
        }

        var schema = DeserializeSchema(form.CurrentVersion?.SchemaJson) ?? DeserializeSchema(form.DraftSchemaJson);

        if (schema is null)
        {
            throw new DashboardAnalyticsException(StatusCodes.Status409Conflict, "Source form schema is not available for dashboard analytics.");
        }

        var validation = DashboardAnalyticsRequestValidator.Validate(schema, request);

        if (!validation.Valid)
        {
            throw new DashboardAnalyticsException(StatusCodes.Status400BadRequest, "Dashboard analytics request is invalid.", validation.Errors);
        }

        var fieldAccess = await permissionService.GetFieldAccessAsync(principal, formId, cancellationToken);
        var sanitizedRequest = EnsureVisibleRequest(request, fieldAccess.HiddenFieldIds);
        var sourceReportConfig = await GetSourceReportConfigAsync(
            principal,
            permissionService,
            formId,
            sanitizedRequest.Source.ReportId,
            schema,
            fieldAccess.HiddenFieldIds,
            cancellationToken);
        var scopedRecordsQuery = await permissionService.ApplyRecordAccessAsync(
            principal,
            dbContext.Records.AsNoTracking().Where(record => record.FormId == formId && !record.IsDeleted && record.Status != RecordStatuses.Deleted),
            formId,
            PlatformPermissions.Form.View,
            cancellationToken);
        var records = await scopedRecordsQuery.ToArrayAsync(cancellationToken);
        var dateGroupingContext = sanitizedRequest.WidgetType == DashboardAnalyticsWidgetTypes.Trend
            ? await GetDateGroupingContextAsync(cancellationToken)
            : null;
        var comparisonWindows = BuildComparisonWindows(sanitizedRequest, DateTimeOffset.UtcNow);
        var effectiveFilters = comparisonWindows?.CurrentFilters ?? sanitizedRequest.Filters;
        var chartConfig = ToChartConfig(sanitizedRequest);
        var chartResult = ChartAggregationEngine.Execute(
            form.Id,
            form.Name,
            chartConfig,
            schema,
            records,
            sourceReportConfig,
            fieldAccess.HiddenFieldIds,
            effectiveFilters,
            dateGroupingContext);
        var seriesDefinitions = GetEffectiveSeries(sanitizedRequest);
        var dataSeries = seriesDefinitions.Select(series =>
        {
            var result = ChartAggregationEngine.Execute(
                form.Id, form.Name, ToChartConfig(sanitizedRequest, series.Metric), schema, records,
                sourceReportConfig, fieldAccess.HiddenFieldIds, effectiveFilters, dateGroupingContext);
            return new DashboardAnalyticsDataSeries(
                series.Id, series.Label, series.DisplayType, series.Color, series.Axis,
                new DashboardAnalyticsMetricDefinition(series.Metric.Type, series.Metric.FieldId), result.Series);
        }).ToArray();

        DashboardKpiComparisonResult? comparison = null;
        if (comparisonWindows is not null)
        {
            var previous = ChartAggregationEngine.Execute(
                form.Id, form.Name, chartConfig, schema, records, sourceReportConfig,
                fieldAccess.HiddenFieldIds, comparisonWindows.PreviousFilters, dateGroupingContext);
            var currentValue = chartResult.Series.FirstOrDefault()?.Value ?? 0m;
            var previousValue = previous.Series.FirstOrDefault()?.Value ?? 0m;
            var difference = currentValue - previousValue;
            var direction = difference > 0 ? "up" : difference < 0 ? "down" : "unchanged";
            decimal? percent = previousValue == 0 ? null : decimal.Round(difference / Math.Abs(previousValue) * 100m, 1);
            comparison = new DashboardKpiComparisonResult(currentValue, previousValue, percent, direction, comparisonWindows.PeriodLabel);
        }

        return new DashboardAnalyticsResponse(
            chartResult.FormId,
            chartResult.FormName,
            sanitizedRequest.Source.ReportId,
            sanitizedRequest.WidgetType,
            sanitizedRequest.Metric,
            chartResult.Series,
            chartResult.Columns,
            chartResult.Rows,
            chartResult.TotalCount,
            dataSeries,
            comparison);
    }

    private async Task<ListReportConfigDefinition?> GetSourceReportConfigAsync(
        ClaimsPrincipal principal,
        PermissionService permissionService,
        Guid formId,
        Guid? reportId,
        FormSchemaDefinition schema,
        IReadOnlySet<string> hiddenFieldIds,
        CancellationToken cancellationToken)
    {
        if (reportId is null)
        {
            return null;
        }

        if (!await permissionService.CanAccessReportAsync(principal, reportId.Value, PlatformPermissions.Report.View, cancellationToken))
        {
            throw new DashboardAnalyticsException(StatusCodes.Status403Forbidden, "Source report access was denied.");
        }

        var report = await dbContext.Reports
            .AsNoTracking()
            .FirstOrDefaultAsync(candidate =>
                candidate.Id == reportId
                && candidate.FormId == formId
                && candidate.Type == ReportTypes.List
                && !candidate.IsDeleted,
                cancellationToken);

        if (report is null)
        {
            throw new DashboardAnalyticsException(StatusCodes.Status404NotFound, "Source report was not found.");
        }

        var config = DeserializeReportConfig(report.ConfigJson);
        var validation = ListReportConfigValidator.Validate(schema, config);

        if (!validation.Valid)
        {
            throw new DashboardAnalyticsException(StatusCodes.Status409Conflict, "Source report config no longer matches the form schema.");
        }

        return RemoveHiddenFields(config, hiddenFieldIds);
    }

    private static void EnsureSourceRequest(DashboardAnalyticsRequest request)
    {
        if (request is null || request.Source is null || request.Source.FormId == Guid.Empty)
        {
            throw new DashboardAnalyticsException(
                StatusCodes.Status400BadRequest,
                "Dashboard analytics request is invalid.",
                new[]
                {
                    new DashboardAnalyticsValidationError("source.formId", "dashboard.analytics.source.form_required", "Source form is required.")
                });
        }
    }

    private static DashboardAnalyticsRequest EnsureVisibleRequest(
        DashboardAnalyticsRequest request,
        IReadOnlySet<string> hiddenFieldIds)
    {
        var sanitized = NormalizeRequest(request);

        if (hiddenFieldIds.Count == 0)
        {
            return sanitized;
        }

        var hiddenMetric = sanitized.Metric.FieldId is not null && hiddenFieldIds.Contains(sanitized.Metric.FieldId);
        var hiddenSeriesMetric = (sanitized.Series ?? Array.Empty<DashboardChartSeriesDefinition>()).Any(series => series.Metric.FieldId is not null && hiddenFieldIds.Contains(series.Metric.FieldId));
        var hiddenGroup = sanitized.GroupByFieldId is not null && hiddenFieldIds.Contains(sanitized.GroupByFieldId);
        var hiddenDate = sanitized.DateFieldId is not null && hiddenFieldIds.Contains(sanitized.DateFieldId);
        var hiddenColumn = (sanitized.Columns ?? Array.Empty<string>()).Any(hiddenFieldIds.Contains);
        var hiddenFilter = (sanitized.Filters ?? Array.Empty<DashboardAnalyticsFilterDefinition>()).Any(filter => hiddenFieldIds.Contains(filter.FieldId));
        var hiddenComparison = sanitized.KpiComparison?.Enabled == true && hiddenFieldIds.Contains(sanitized.KpiComparison.DateFieldId);

        if (hiddenMetric || hiddenSeriesMetric || hiddenGroup || hiddenDate || hiddenColumn || hiddenFilter || hiddenComparison)
        {
            throw new DashboardAnalyticsException(StatusCodes.Status403Forbidden, "Dashboard analytics request references a hidden field.");
        }

        return sanitized;
    }

    private static DashboardAnalyticsRequest NormalizeRequest(DashboardAnalyticsRequest request)
    {
        var normalizedSeries = (request.Series ?? Array.Empty<DashboardChartSeriesDefinition>()).Select(series => series with
        {
            Id = series.Id.Trim(),
            Label = series.Label.Trim(),
            Metric = new ChartMetricDefinition(series.Metric.Type.Trim(), NormalizeOptional(series.Metric.FieldId)),
            DisplayType = series.DisplayType.Trim(),
            Color = series.Color.Trim(),
            Axis = series.Axis.Trim()
        }).ToArray();
        return request with
        {
            WidgetType = request.WidgetType.Trim(),
            Metric = new DashboardAnalyticsMetricDefinition(request.Metric.Type.Trim(), NormalizeOptional(request.Metric.FieldId)),
            GroupByFieldId = NormalizeOptional(request.GroupByFieldId),
            DateFieldId = NormalizeOptional(request.DateFieldId),
            DateGranularity = NormalizeOptional(request.DateGranularity) ?? DashboardDateGranularities.Day,
            EmptyPeriodBehavior = NormalizeOptional(request.EmptyPeriodBehavior) ?? DashboardEmptyPeriodBehaviors.Omit,
            NullValueBehavior = NormalizeOptional(request.NullValueBehavior) ?? DashboardNullValueBehaviors.Ignore,
            Columns = (request.Columns ?? Array.Empty<string>())
                .Select(column => column.Trim())
                .Where(column => column.Length > 0)
                .Distinct(StringComparer.Ordinal)
                .ToArray(),
            Limit = request.Limit ?? 10,
            Filters = (request.Filters ?? Array.Empty<DashboardAnalyticsFilterDefinition>()).Select(filter => filter with
            {
                FieldId = filter.FieldId.Trim(),
                Values = (filter.Values ?? Array.Empty<string>()).Select(value => value.Trim()).Where(value => value.Length > 0).Distinct(StringComparer.OrdinalIgnoreCase).ToArray(),
                Start = NormalizeOptional(filter.Start),
                End = NormalizeOptional(filter.End)
            }).ToArray(),
            Series = normalizedSeries,
            KpiComparison = request.KpiComparison is null ? null : request.KpiComparison with
            {
                DateFieldId = request.KpiComparison.DateFieldId.Trim(),
                Period = request.KpiComparison.Period.Trim()
            }
        };
    }

    private static ComparisonWindows? BuildComparisonWindows(DashboardAnalyticsRequest request, DateTimeOffset now)
    {
        var comparison = request.KpiComparison;
        if (comparison?.Enabled != true || !DashboardKpiComparisonPeriods.Days.TryGetValue(comparison.Period, out var days)) return null;
        var currentEnd = now.UtcDateTime.Date.AddDays(1);
        var currentStart = currentEnd.AddDays(-days);
        var previousStart = currentStart.AddDays(-days);
        var baseFilters = (request.Filters ?? Array.Empty<DashboardAnalyticsFilterDefinition>()).Where(filter => !string.Equals(filter.FieldId, comparison.DateFieldId, StringComparison.Ordinal)).ToArray();
        DashboardAnalyticsFilterDefinition Window(DateTime start, DateTime end) => new(comparison.DateFieldId, Start: start.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), End: end.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture));
        return new ComparisonWindows(
            baseFilters.Append(Window(currentStart, currentEnd)).ToArray(),
            baseFilters.Append(Window(previousStart, currentStart)).ToArray(),
            $"previous {days} days");
    }

    private sealed record ComparisonWindows(IReadOnlyList<DashboardAnalyticsFilterDefinition> CurrentFilters, IReadOnlyList<DashboardAnalyticsFilterDefinition> PreviousFilters, string PeriodLabel);

    private static IReadOnlyList<DashboardChartSeriesDefinition> GetEffectiveSeries(DashboardAnalyticsRequest request)
    {
        return request.Series is { Count: > 0 } ? request.Series : new[]
        {
            new DashboardChartSeriesDefinition("primary", "Primary", new ChartMetricDefinition(request.Metric.Type, request.Metric.FieldId))
        };
    }

    private static ChartWidgetConfigDefinition ToChartConfig(DashboardAnalyticsRequest request, ChartMetricDefinition? metric = null)
    {
        return new ChartWidgetConfigDefinition(
            ToChartWidgetType(request.WidgetType),
            metric ?? new ChartMetricDefinition(request.Metric.Type, request.Metric.FieldId),
            request.GroupByFieldId,
            request.DateFieldId,
            request.Columns,
            request.Limit,
            request.Source.ReportId,
            request.Series,
            DateGranularity: request.DateGranularity,
            EmptyPeriodBehavior: request.EmptyPeriodBehavior,
            NullValueBehavior: request.NullValueBehavior);
    }

    private async Task<ChartDateGroupingContext> GetDateGroupingContextAsync(CancellationToken cancellationToken)
    {
        var localization = await dbContext.WorkspaceLocalizations.AsNoTracking().SingleOrDefaultAsync(cancellationToken);
        return new ChartDateGroupingContext(
            localization?.DefaultTimeZone ?? LocalizationService.FallbackTimeZone,
            localization?.FirstDayOfWeek ?? LocalizationService.FallbackFirstDayOfWeek);
    }

    private static string ToChartWidgetType(string widgetType)
    {
        return widgetType switch
        {
            DashboardAnalyticsWidgetTypes.Summary => ChartWidgetTypes.NumberCard,
            DashboardAnalyticsWidgetTypes.Breakdown => ChartWidgetTypes.ChoiceBreakdown,
            DashboardAnalyticsWidgetTypes.Trend => ChartWidgetTypes.DateTrend,
            DashboardAnalyticsWidgetTypes.Table => ChartWidgetTypes.Table,
            _ => widgetType
        };
    }

    private static ListReportConfigDefinition RemoveHiddenFields(
        ListReportConfigDefinition config,
        IReadOnlySet<string> hiddenFieldIds)
    {
        if (hiddenFieldIds.Count == 0)
        {
            return config;
        }

        return config with
        {
            Columns = config.Columns.Where(column => !hiddenFieldIds.Contains(column.FieldId)).ToArray(),
            Filters = config.Filters.Where(filter => !hiddenFieldIds.Contains(filter.FieldId)).ToArray(),
            Sort = config.Sort.Where(sort => !hiddenFieldIds.Contains(sort.FieldId)).ToArray()
        };
    }

    private static ListReportConfigDefinition DeserializeReportConfig(JsonDocument configJson)
    {
        return configJson.RootElement.Deserialize<ListReportConfigDefinition>(JsonOptions)
            ?? new ListReportConfigDefinition(1, Array.Empty<ListReportColumnDefinition>(), Array.Empty<ListReportFilterDefinition>(), Array.Empty<ListReportSortDefinition>());
    }

    private static FormSchemaDefinition? DeserializeSchema(JsonDocument? schemaJson)
    {
        return schemaJson?.RootElement.Deserialize<FormSchemaDefinition>(JsonOptions);
    }

    private static string? NormalizeOptional(string? value)
    {
        var normalized = value?.Trim();
        return string.IsNullOrWhiteSpace(normalized) ? null : normalized;
    }
}
