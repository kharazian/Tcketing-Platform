using System.Text.RegularExpressions;
using TicketingPlatform.Api.Domain.Entities;
using TicketingPlatform.Api.Modules.Forms;

namespace TicketingPlatform.Api.Modules.Printing;

public static class PrintTemplateValidator
{
    private const int MaxLogoBytes = 256 * 1024;
    private static readonly Regex LogoDataUrlPattern = new(
        @"^data:(image/png|image/jpeg|image/webp);base64,([a-z0-9+/]+={0,2})$",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    public static PrintTemplateValidationResult Validate(PrintTemplateConfig config, string templateType, FormSchemaDefinition? schema = null)
    {
        var errors = new List<PrintTemplateValidationError>();
        var validFieldIds = ResolveValidFieldIds(templateType, schema);

        if (config.SchemaVersion != 1)
        {
            errors.Add(Error("config.schemaVersion", "print_template.schema_version.unsupported", "Template schema version must be 1."));
        }

        if (!PrintTemplateTypes.Supported.Contains(config.Type) || !string.Equals(config.Type, templateType, StringComparison.Ordinal))
        {
            errors.Add(Error("config.type", "print_template.type.invalid", "Template config type must match the template type."));
        }

        if (string.IsNullOrWhiteSpace(config.Header.Title))
        {
            errors.Add(Error("config.header.title", "print_template.header.title_required", "Header title is required."));
        }

        ValidateLogoUrl(config.Header.LogoUrl, errors);
        ValidateLayout(config.Layout, errors);

        if (config.Sections.Count == 0)
        {
            errors.Add(Error("config.sections", "print_template.sections.required", "At least one section is required."));
        }

        var ids = new HashSet<string>(StringComparer.Ordinal);
        for (var index = 0; index < config.Sections.Count; index += 1)
        {
            var section = config.Sections[index];
            var path = $"config.sections[{index}]";

            if (string.IsNullOrWhiteSpace(section.Id))
            {
                errors.Add(Error($"{path}.id", "print_template.section.id_required", "Section id is required."));
            }
            else if (!ids.Add(section.Id.Trim()))
            {
                errors.Add(Error($"{path}.id", "print_template.section.id_duplicate", "Section ids must be unique."));
            }

            if (string.IsNullOrWhiteSpace(section.Title))
            {
                errors.Add(Error($"{path}.title", "print_template.section.title_required", "Section title is required."));
            }

            if (!PrintTemplateSectionKinds.Supported.Contains(section.Kind))
            {
                errors.Add(Error($"{path}.kind", "print_template.section.kind_invalid", "Section kind is not supported."));
            }

            if (templateType == PrintTemplateTypes.Record && section.Kind == PrintTemplateSectionKinds.Table)
            {
                errors.Add(Error($"{path}.kind", "print_template.section.table_record", "Record templates cannot use table sections."));
            }

            if (templateType == PrintTemplateTypes.Report && section.Kind == PrintTemplateSectionKinds.Fields)
            {
                errors.Add(Error($"{path}.kind", "print_template.section.fields_report", "Report templates cannot use field sections."));
            }

            if (validFieldIds is not null && section.Kind is PrintTemplateSectionKinds.Fields or PrintTemplateSectionKinds.Table)
            {
                ValidateFieldIds(section.FieldIds, validFieldIds, $"{path}.fieldIds", errors);
            }

            ValidateConditions(section.Conditions, validFieldIds, $"{path}.conditions", errors);
        }

        return new PrintTemplateValidationResult(errors);
    }

    private static void ValidateLayout(PrintTemplateLayoutConfig? layout, List<PrintTemplateValidationError> errors)
    {
        if (layout is null)
        {
            return;
        }

        if (!PrintTemplatePageSizes.Supported.Contains(layout.PageSize?.Trim() ?? string.Empty))
        {
            errors.Add(Error("config.layout.pageSize", "print_template.layout.page_size_invalid", "Page size must be Letter or A4."));
        }

        if (!PrintTemplateOrientations.Supported.Contains(layout.Orientation?.Trim() ?? string.Empty))
        {
            errors.Add(Error("config.layout.orientation", "print_template.layout.orientation_invalid", "Orientation must be portrait or landscape."));
        }

        if (!PrintTemplateMargins.Supported.Contains(layout.Margin?.Trim() ?? string.Empty))
        {
            errors.Add(Error("config.layout.margin", "print_template.layout.margin_invalid", "Margin must be narrow, normal, or wide."));
        }
    }

    private static void ValidateLogoUrl(string? logoUrl, List<PrintTemplateValidationError> errors)
    {
        var value = logoUrl?.Trim();

        if (string.IsNullOrWhiteSpace(value))
        {
            return;
        }

        if (IsHttpLogoUrl(value) || IsImageDataUrl(value))
        {
            return;
        }

        errors.Add(Error("config.header.logoUrl", "print_template.header.logo_url_invalid", "Logo URL must be http, https, or a PNG/JPEG/WebP data URL."));
    }

    private static bool IsHttpLogoUrl(string value)
    {
        return Uri.TryCreate(value, UriKind.Absolute, out var uri)
            && (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps);
    }

    private static bool IsImageDataUrl(string value)
    {
        var match = LogoDataUrlPattern.Match(value);

        if (!match.Success)
        {
            return false;
        }

        return GetBase64ByteLength(match.Groups[2].Value) <= MaxLogoBytes;
    }

    private static int GetBase64ByteLength(string base64)
    {
        var padding = base64.EndsWith("==", StringComparison.Ordinal) ? 2 : base64.EndsWith('=') ? 1 : 0;
        return (base64.Length * 3 / 4) - padding;
    }

    private static IReadOnlySet<string>? ResolveValidFieldIds(string templateType, FormSchemaDefinition? schema)
    {
        if (schema is null)
        {
            return null;
        }

        if (templateType == PrintTemplateTypes.Record)
        {
            return schema.Fields.Select(field => field.Id).ToHashSet(StringComparer.Ordinal);
        }

        if (templateType == PrintTemplateTypes.Report)
        {
            return FormReportableFieldMetadata.GetReportableFieldsById(schema).Keys.ToHashSet(StringComparer.Ordinal);
        }

        return null;
    }

    private static void ValidateFieldIds(
        IReadOnlyList<string>? fieldIds,
        IReadOnlySet<string> validFieldIds,
        string path,
        List<PrintTemplateValidationError> errors)
    {
        if (fieldIds is null)
        {
            return;
        }

        for (var index = 0; index < fieldIds.Count; index += 1)
        {
            var fieldId = fieldIds[index].Trim();
            var fieldPath = $"{path}[{index}]";

            if (string.IsNullOrWhiteSpace(fieldId))
            {
                errors.Add(Error(fieldPath, "print_template.field.required", "Field id is required."));
                continue;
            }

            if (!validFieldIds.Contains(fieldId))
            {
                errors.Add(Error(fieldPath, "print_template.field.unknown", "Template field does not exist for this template scope."));
            }
        }
    }

    private static void ValidateConditions(
        IReadOnlyList<PrintTemplateSectionConditionConfig>? conditions,
        IReadOnlySet<string>? validFieldIds,
        string path,
        List<PrintTemplateValidationError> errors)
    {
        if (conditions is null)
        {
            return;
        }

        for (var index = 0; index < conditions.Count; index += 1)
        {
            var condition = conditions[index];
            var conditionPath = $"{path}[{index}]";
            var fieldId = condition.FieldId?.Trim() ?? string.Empty;
            var operatorName = condition.Operator?.Trim() ?? string.Empty;

            if (string.IsNullOrWhiteSpace(fieldId))
            {
                errors.Add(Error($"{conditionPath}.fieldId", "print_template.condition.field_required", "Condition field is required."));
            }
            else if (validFieldIds is not null && !validFieldIds.Contains(fieldId))
            {
                errors.Add(Error($"{conditionPath}.fieldId", "print_template.condition.field_unknown", "Condition field does not exist for this template scope."));
            }

            if (!PrintTemplateConditionOperators.Supported.Contains(operatorName))
            {
                errors.Add(Error($"{conditionPath}.operator", "print_template.condition.operator_invalid", "Condition operator is not supported."));
            }

            if (PrintTemplateConditionOperators.RequiresValue.Contains(operatorName)
                && string.IsNullOrWhiteSpace(condition.Value))
            {
                errors.Add(Error($"{conditionPath}.value", "print_template.condition.value_required", "Condition value is required for this operator."));
            }
        }
    }

    private static PrintTemplateValidationError Error(string path, string code, string message)
    {
        return new PrintTemplateValidationError(path, code, message);
    }
}
