import '../../../core/models/location.dart';
import 'user.dart';

enum AuthStatus {
  initial,
  unauthenticated,
  mustChangePassword,
  needsLocation,
  authenticated,
}

class AuthState {
  const AuthState({
    this.status = AuthStatus.initial,
    this.user,
    this.locations = const [],
    this.selectedLocation,
    this.isLoading = false,
    this.errorMessage,
    this.twoFactorChallengeToken,
  });

  final AuthStatus status;
  final User? user;
  final List<Location> locations;
  final Location? selectedLocation;
  final bool isLoading;
  final String? errorMessage;
  final String? twoFactorChallengeToken;

  AuthState copyWith({
    AuthStatus? status,
    User? user,
    List<Location>? locations,
    Location? selectedLocation,
    bool clearSelectedLocation = false,
    bool? isLoading,
    String? errorMessage,
    bool clearError = false,
    String? twoFactorChallengeToken,
    bool clearTwoFactorChallenge = false,
  }) {
    return AuthState(
      status: status ?? this.status,
      user: user ?? this.user,
      locations: locations ?? this.locations,
      selectedLocation: clearSelectedLocation
          ? null
          : (selectedLocation ?? this.selectedLocation),
      isLoading: isLoading ?? this.isLoading,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
      twoFactorChallengeToken: clearTwoFactorChallenge
          ? null
          : (twoFactorChallengeToken ?? this.twoFactorChallengeToken),
    );
  }
}
