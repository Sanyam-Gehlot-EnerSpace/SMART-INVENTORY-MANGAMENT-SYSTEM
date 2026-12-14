enum TransferStatus {
  pendingApproval('PENDING_APPROVAL'),
  inTransit('IN_TRANSIT'),
  received('RECEIVED'),
  mismatch('MISMATCH'),
  rejected('REJECTED'),
  cancelled('CANCELLED');

  const TransferStatus(this.value);
  final String value;

  static TransferStatus fromString(String raw) {
    return TransferStatus.values.firstWhere(
      (e) => e.value == raw,
      orElse: () => TransferStatus.pendingApproval,
    );
  }
}

class TransferLine {
  const TransferLine({
    required this.itemId,
    required this.itemName,
    required this.sentQty,
    this.receivedQty,
  });

  final String itemId;
  final String itemName;
  final num sentQty;
  final num? receivedQty;

  factory TransferLine.fromJson(Map<String, dynamic> json) {
    return TransferLine(
      itemId: json['itemId'] as String,
      itemName: json['itemName'] as String,
      sentQty: json['sentQty'] as num,
      receivedQty: json['receivedQty'] as num?,
    );
  }
}

class Transfer {
  const Transfer({
    required this.id,
    required this.number,
    required this.fromLocationId,
    required this.toLocationId,
    required this.status,
    required this.lines,
    required this.createdByName,
    required this.createdAt,
  });

  final String id;
  final String number;
  final String fromLocationId;
  final String toLocationId;
  final TransferStatus status;
  final List<TransferLine> lines;
  final String createdByName;
  final DateTime createdAt;

  factory Transfer.fromJson(Map<String, dynamic> json) {
    final createdBy = json['createdBy'] as Map<String, dynamic>? ?? const {};
    final linesRaw = json['lines'] as List<dynamic>? ?? const [];
    return Transfer(
      id: json['id'] as String,
      number: json['number'] as String,
      fromLocationId: json['fromLocationId'] as String,
      toLocationId: json['toLocationId'] as String,
      status: TransferStatus.fromString(json['status'] as String),
      lines: linesRaw
          .map((e) => TransferLine.fromJson(e as Map<String, dynamic>))
          .toList(),
      createdByName: createdBy['name'] as String? ?? 'Staff',
      createdAt: DateTime.parse(json['createdAt'] as String),
    );
  }
}
