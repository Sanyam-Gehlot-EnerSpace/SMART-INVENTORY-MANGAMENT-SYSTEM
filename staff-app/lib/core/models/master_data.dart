class Category {
  const Category({
    required this.id,
    required this.name,
    this.parentId,
  });

  final String id;
  final String name;
  final String? parentId;

  factory Category.fromJson(Map<String, dynamic> json) {
    return Category(
      id: json['id'] as String,
      name: json['name'] as String,
      parentId: json['parentId'] as String?,
    );
  }
}

class Bin {
  const Bin({
    required this.id,
    required this.locationId,
    required this.code,
  });

  final String id;
  final String locationId;
  final String code;

  factory Bin.fromJson(Map<String, dynamic> json) {
    return Bin(
      id: json['id'] as String,
      locationId: json['locationId'] as String,
      code: json['code'] as String,
    );
  }
}

class ReasonCode {
  const ReasonCode({
    required this.code,
    required this.label,
    required this.appliesTo,
  });

  final String code;
  final String label;
  final List<String> appliesTo;

  factory ReasonCode.fromJson(Map<String, dynamic> json) {
    return ReasonCode(
      code: json['code'] as String,
      label: json['label'] as String,
      appliesTo: (json['appliesTo'] as List<dynamic>? ?? const [])
          .map((e) => e as String)
          .toList(),
    );
  }
}

class AppSettings {
  const AppSettings({
    required this.transferApprovalQty,
    required this.adjustmentApprovalQty,
    required this.photoRequiredAboveQty,
    required this.reasonCodes,
  });

  final num transferApprovalQty;
  final num adjustmentApprovalQty;
  final num photoRequiredAboveQty;
  final List<ReasonCode> reasonCodes;

  factory AppSettings.fromJson(Map<String, dynamic> json) {
    final codes = json['reasonCodes'] as List<dynamic>? ?? const [];
    return AppSettings(
      transferApprovalQty: json['transferApprovalQty'] as num? ?? 0,
      adjustmentApprovalQty: json['adjustmentApprovalQty'] as num? ?? 0,
      photoRequiredAboveQty: json['photoRequiredAboveQty'] as num? ?? 0,
      reasonCodes: codes
          .map((e) => ReasonCode.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }
}
