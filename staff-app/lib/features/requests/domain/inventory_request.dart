class UserSummary {
  const UserSummary({required this.id, required this.name});

  final String id;
  final String name;

  factory UserSummary.fromJson(Map<String, dynamic> json) {
    return UserSummary(
      id: json['id'] as String,
      name: json['name'] as String,
    );
  }
}

class NewItemDraft {
  const NewItemDraft({
    required this.name,
    required this.categoryId,
    required this.unitId,
    this.barcode,
  });

  final String name;
  final String categoryId;
  final String unitId;
  final String? barcode;

  factory NewItemDraft.fromJson(Map<String, dynamic> json) {
    return NewItemDraft(
      name: json['name'] as String,
      categoryId: json['categoryId'] as String,
      unitId: json['unitId'] as String,
      barcode: json['barcode'] as String?,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'name': name,
      'categoryId': categoryId,
      'unitId': unitId,
      if (barcode != null && barcode!.isNotEmpty) 'barcode': barcode,
    };
  }
}

class InventoryRequest {
  const InventoryRequest({
    required this.id,
    required this.type,
    required this.status,
    this.itemId,
    required this.locationId,
    this.binId,
    this.qtyDelta,
    this.reasonCode,
    this.note,
    required this.photoUrls,
    this.newItem,
    this.requestedBy,
    this.decidedBy,
    this.decisionComment,
    required this.createdAt,
    this.decidedAt,
  });

  final String id;
  final String type;
  final String status;
  final String? itemId;
  final String locationId;
  final String? binId;
  final num? qtyDelta;
  final String? reasonCode;
  final String? note;
  final List<String> photoUrls;
  final NewItemDraft? newItem;
  final UserSummary? requestedBy;
  final UserSummary? decidedBy;
  final String? decisionComment;
  final DateTime createdAt;
  final DateTime? decidedAt;

  factory InventoryRequest.fromJson(Map<String, dynamic> json) {
    return InventoryRequest(
      id: json['id'] as String,
      type: json['type'] as String,
      status: json['status'] as String,
      itemId: json['itemId'] as String?,
      locationId: json['locationId'] as String,
      binId: json['binId'] as String?,
      qtyDelta: json['qtyDelta'] as num?,
      reasonCode: json['reasonCode'] as String?,
      note: json['note'] as String?,
      photoUrls: (json['photoUrls'] as List<dynamic>? ?? const [])
          .map((e) => e as String)
          .toList(),
      newItem: json['newItem'] is Map<String, dynamic>
          ? NewItemDraft.fromJson(json['newItem'] as Map<String, dynamic>)
          : null,
      requestedBy: json['requestedBy'] is Map<String, dynamic>
          ? UserSummary.fromJson(json['requestedBy'] as Map<String, dynamic>)
          : null,
      decidedBy: json['decidedBy'] is Map<String, dynamic>
          ? UserSummary.fromJson(json['decidedBy'] as Map<String, dynamic>)
          : null,
      decisionComment: json['decisionComment'] as String?,
      createdAt: DateTime.parse(json['createdAt'] as String),
      decidedAt: json['decidedAt'] != null
          ? DateTime.parse(json['decidedAt'] as String)
          : null,
    );
  }
}
