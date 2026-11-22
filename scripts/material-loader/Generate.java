/*
 * Shape definitions adapted from AndroidX MaterialShapes.kt.
 * Copyright 2024 The Android Open Source Project
 * Licensed under the Apache License, Version 2.0 (see LICENSE-AndroidX.txt).
 * Modified: Java build-time exporter; only the seven loading shapes are retained.
 */
import androidx.graphics.shapes.*;
import java.lang.reflect.Proxy;
import java.util.*;

public final class Generate {
    // x, y, corner radius; all selected shapes use zero corner smoothing.
    static RoundedPolygon custom(float[][] points, int reps, boolean mirror) {
        List<Float> vertices = new ArrayList<>();
        List<CornerRounding> rounding = new ArrayList<>();
        int sections = mirror ? reps * 2 : reps;
        double firstAngle = Math.atan2(points[0][1] - .5, points[0][0] - .5);
        for (int section = 0; section < sections; section++) {
            for (int index = 0; index < points.length; index++) {
                int i = mirror && section % 2 == 1 ? points.length - 1 - index : index;
                if (mirror && section % 2 == 1 && i == 0) continue;
                double x = points[i][0] - .5, y = points[i][1] - .5;
                double angle = Math.atan2(y, x), step = 2 * Math.PI / sections;
                if (mirror && section % 2 == 1) angle = step - angle + 2 * firstAngle;
                angle += step * section;
                double radius = Math.hypot(x, y);
                vertices.add((float)(.5 + radius * Math.cos(angle)));
                vertices.add((float)(.5 + radius * Math.sin(angle)));
                rounding.add(new CornerRounding(points[i][2], 0));
            }
        }
        float[] v = new float[vertices.size()];
        for (int i = 0; i < v.length; i++) v[i] = vertices.get(i);
        return RoundedPolygonKt.RoundedPolygon(v, CornerRounding.Unrounded, rounding, .5f, .5f);
    }
    static RoundedPolygon transform(RoundedPolygon p, double rotation, double sy) {
        double c = Math.cos(rotation), s = Math.sin(rotation);
        // Kotlin's inline Point return type is a packed FloatFloatPair.
        PointTransformer t = (PointTransformer) Proxy.newProxyInstance(
            Generate.class.getClassLoader(), new Class<?>[]{PointTransformer.class}, (proxy, method, args) -> {
                double x = (Float)args[0], y = (Float)args[1] * sy;
                float tx = (float)(x*c-y*s), ty = (float)(x*s+y*c);
                return ((long)Float.floatToRawIntBits(tx) << 32) | (Float.floatToRawIntBits(ty) & 0xffffffffL);
            });
        return p.transformed(t);
    }
    static String cubics(List<Cubic> curves) {
        StringJoiner result = new StringJoiner(",", "[", "]");
        for (Cubic c : curves) {
            for (float value : new float[]{c.getAnchor0X(), c.getAnchor0Y(), c.getControl0X(), c.getControl0Y(),
                    c.getControl1X(), c.getControl1Y(), c.getAnchor1X(), c.getAnchor1Y()})
                result.add(String.format(Locale.ROOT, "%.7f", value));
        }
        return result.toString();
    }
    public static void main(String[] args) {
        RoundedPolygon[] shapes = {
            custom(new float[][]{{.193f,.277f,.053f},{.176f,.055f,.053f}},10,false),
            transform(ShapesKt.star(RoundedPolygon.Companion,9,1f,.8f,new CornerRounding(.5f,0)), -Math.PI/2,1),
            custom(new float[][]{{.500f,-.009f,.172f},{1.030f,.365f,.164f},{.828f,.970f,.169f}},1,true),
            custom(new float[][]{{.961f,.039f,.426f},{1.001f,.428f,0},{1.000f,.609f,1}},2,true),
            ShapesKt.star(RoundedPolygon.Companion,8,1f,.8f,new CornerRounding(.15f,0)),
            custom(new float[][]{{1.237f,1.236f,.258f},{.500f,.918f,.233f}},4,false),
            transform(ShapesKt.circle(RoundedPolygon.Companion),-Math.PI/4,.64)
        };
        float scale = 1;
        for (int i = 0; i < shapes.length; i++) {
            shapes[i] = shapes[i].normalized();
            float[] b = shapes[i].calculateBounds(), m = shapes[i].calculateMaxBounds(new float[4]);
            scale = Math.min(scale, Math.max((b[2]-b[0])/(m[2]-m[0]), (b[3]-b[1])/(m[3]-m[1])));
        }
        System.out.println("{\"scale\":" + scale + ",\"morphs\":[");
        for (int i = 0; i < shapes.length; i++) {
            Morph morph = new Morph(shapes[i], shapes[(i+1)%shapes.length]);
            System.out.print("[" + cubics(morph.asCubics(0)) + "," + cubics(morph.asCubics(1)) + "]");
            System.out.println(i == shapes.length-1 ? "" : ",");
        }
        System.out.println("]}");
    }
}
