# Material loading indicator geometry

The runtime data is generated with **AndroidX graphics-shapes 1.1.0**. The
seven shape definitions are adapted from `MaterialShapes.kt` in AndroidX commit
`8bb05338948563b06d8a13e186f2bcaf8064855f`:

https://github.com/androidx/androidx/blob/8bb05338948563b06d8a13e186f2bcaf8064855f/compose/material3/material3/src/commonMain/kotlin/androidx/compose/material3/MaterialShapes.kt

The sequence and motion reference are `LoadingIndicator.kt` at the same commit:
SoftBurst → Cookie9Sided → Pentagon → Pill → Sunny → Cookie4Sided → Oval.
T3's Android `AppActivityIndicator.android.tsx` delegates to Expo's Material
LoadingIndicator; the desktop MorphIcon is unrelated.

`Generate.java` retains those shape parameters and uses AndroidX's own
`RoundedPolygon` and `Morph` matching. Its output contains both endpoints of
every matched cubic, plus the rotation-safe scale. Java is a generation tool
only; the app has no Java, Kotlin, AndroidX or new npm runtime dependency.
The generated data, definitions and adapted motion are Apache-2.0; the original
copyright and full license are retained in this directory and the data header.

## Reproduce

Use a JDK 11 or later. Download these exact build-time artifacts into a temporary
directory (do not commit the jars):

- `https://dl.google.com/dl/android/maven2/androidx/graphics/graphics-shapes-desktop/1.1.0/graphics-shapes-desktop-1.1.0.jar`
- `https://dl.google.com/dl/android/maven2/androidx/collection/collection-jvm/1.5.0/collection-jvm-1.5.0.jar`
- `https://repo.maven.apache.org/maven2/org/jetbrains/kotlin/kotlin-stdlib/2.1.20/kotlin-stdlib-2.1.20.jar`

From the repository root, replacing `/tmp/cinesphere-material` with that directory:

```sh
javac -cp '/tmp/cinesphere-material/*' -d /tmp/cinesphere-material scripts/material-loader/Generate.java
java -cp '/tmp/cinesphere-material/*:/tmp/cinesphere-material' Generate > /tmp/cinesphere-material/geometry.json
python3 scripts/material-loader/package.py /tmp/cinesphere-material/geometry.json
```

`LoadingShapeData.cs` is the single data source used by the native evaluator and
injected SVG. Both render cubic paths with a white fill, the Material 38/48
active-size ratio, a 650ms morph cadence, damping ratio 0.6, stiffness 200,
a spring-driven quarter turn per morph and a 4666ms global rotation.

Adaptations: the analytic spring is normalized at 650ms to settle continuously
without relying on Android's frame-based spring completion. Morph progress is
clamped while rotation retains spring overshoot. Exact cubic extrema, rather
than control-point bounds, center each frame: subdivision changes between morph
pairs must not shift the silhouette. Browser reduced motion freezes the first
shape. Native visibility/pause lifecycle retains its existing timer behavior;
there is no new native accessibility preference integration.
