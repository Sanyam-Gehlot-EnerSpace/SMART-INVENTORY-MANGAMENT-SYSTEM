class Movement {
  const Movement({
    required this.id,
    required this.type,
    required this.itemId,
    required this.itemName,
    required this.locationId,
    this.binId,
    required this.qty,
    this.reasonCode,
    this.note,
    required this.userId,
    required this.userName,
    this.approvedById,
    required this.createdAt,
    this.reversalOfId,
  });

  final String id;
  final String type;
  final String itemId;
  final String itemName;
  final String locationId;
  final String? binId;
  final num qty;
  final String? reasonCode;
  final String? note;
  final String userId;
  final String userName;
  final String? approvedById;
  final DateTime createdAt;
  final String? reversalOfId;

  factory Movement.fromJson(Map<String, dynamic> json) {
    return Movement(
      id: json['id'] as String,
      type: json['type'] as String,
      itemId: json['itemId'] as String,
      itemName: json['itemName'] as String,
      locationId: json['locationId'] as String,
      binId: json['binId'] as String?,
      qty: json['qty'] as num,
      reasonCode: json['reasonCode'] as String?,
      note: json['note'] as String?,
      userId: json['userId'] as String,
      userName: json['userName'] as String,
      approvedById: json['approvedById'] as String?,
      createdAt: DateTime.parse(json['createdAt'] as String),
      reversalOfId: json['reversalOfId'] as String?,
    );
  }
}
