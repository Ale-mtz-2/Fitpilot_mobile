# Add project specific ProGuard rules here.
# By default, the flags in this file are appended to flags specified
# in /usr/local/Cellar/android-sdk/24.3.3/tools/proguard/proguard-android.txt
# You can edit the include path and order by changing the proguardFiles
# directive in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# react-native-reanimated
-keep class com.swmansion.reanimated.** { *; }
-keep class com.facebook.react.turbomodule.** { *; }

# Módulo nativo propio de Health Connect (Expo Modules usa reflexión).
-keep class expo.modules.fitpilothealth.** { *; }

# Health Connect: los tipos de registro se resuelven por clase.
-keep class androidx.health.connect.client.** { *; }

# Conserva nombres de archivo y líneas en los stack traces desofuscados.
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# Add any project specific keep options here:
