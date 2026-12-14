enum TaskType {
  receiveTransfer('RECEIVE_TRANSFER'),
  fixRequest('FIX_REQUEST');

  const TaskType(this.value);
  final String value;

  static TaskType fromString(String raw) {
    return TaskType.values.firstWhere(
      (e) => e.value == raw,
      orElse: () => TaskType.receiveTransfer,
    );
  }
}

enum TaskPriority {
  normal('NORMAL'),
  high('HIGH');

  const TaskPriority(this.value);
  final String value;

  static TaskPriority fromString(String raw) {
    return TaskPriority.values.firstWhere(
      (e) => e.value == raw,
      orElse: () => TaskPriority.normal,
    );
  }
}

class TaskItem {
  const TaskItem({
    required this.id,
    required this.type,
    required this.refId,
    required this.title,
    required this.locationId,
    required this.itemCount,
    required this.priority,
    required this.createdAt,
  });

  final String id;
  final TaskType type;
  final String refId;
  final String title;
  final String locationId;
  final int itemCount;
  final TaskPriority priority;
  final DateTime createdAt;

  factory TaskItem.fromJson(Map<String, dynamic> json) {
    return TaskItem(
      id: json['id'] as String,
      type: TaskType.fromString(json['type'] as String),
      refId: json['refId'] as String,
      title: json['title'] as String,
      locationId: json['locationId'] as String,
      itemCount: (json['itemCount'] as num).toInt(),
      priority: TaskPriority.fromString(json['priority'] as String),
      createdAt: DateTime.parse(json['createdAt'] as String),
    );
  }
}
