#!/usr/bin/env python3
"""
noir-island — Blender Python (bpy) Studio Automation.
Generates Apple OLED x Signature Red Rim 3D Assets with 100% alpha transparency.
Compatible with Blender 4.x / 4.5 LTS.

Usage:
  blender -b -P scripts/blender_studio_render.py -- [all|orb|vinyl|tesseract|tire]
"""

import sys
import os
import math

try:
    import bpy
    import bmesh
except ImportError:
    print("This script must be executed inside Blender via: blender -b -P scripts/blender_studio_render.py")
    sys.exit(1)

def reset_scene():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    for block in bpy.data.meshes:
        if block.users == 0:
            bpy.data.meshes.remove(block)
    for block in bpy.data.materials:
        if block.users == 0:
            bpy.data.materials.remove(block)

def setup_render_engine(res=192):
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE_NEXT'
    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.color_depth = '8'

def setup_studio_lighting():
    # 1. Top-Left Cool-White Rim Light
    rim_data = bpy.data.lights.new(name="AppleRimLight", type='AREA')
    rim_data.energy = 450.0
    rim_data.color = (1.0, 1.0, 1.0)
    rim_data.size = 1.2
    rim_obj = bpy.data.objects.new(name="AppleRimLight", object_data=rim_data)
    bpy.context.collection.objects.link(rim_obj)
    rim_obj.location = (-1.8, -1.5, 2.4)
    rim_obj.rotation_euler = (math.radians(45), math.radians(-30), math.radians(-35))

    # 2. Key Light
    key_data = bpy.data.lights.new(name="AppleKeyLight", type='AREA')
    key_data.energy = 220.0
    key_data.color = (0.95, 0.95, 0.98)
    key_data.size = 2.0
    key_obj = bpy.data.objects.new(name="AppleKeyLight", object_data=key_data)
    bpy.context.collection.objects.link(key_obj)
    key_obj.location = (1.2, -2.2, 1.5)
    key_obj.rotation_euler = (math.radians(55), 0, math.radians(25))

    # 3. Subtle Red Accent Bounce
    accent_data = bpy.data.lights.new(name="ScuderiaAccentLight", type='POINT')
    accent_data.energy = 80.0
    accent_data.color = (1.0, 0.15, 0.10) # #FF3B30
    accent_obj = bpy.data.objects.new(name="ScuderiaAccentLight", object_data=accent_data)
    bpy.context.collection.objects.link(accent_obj)
    accent_obj.location = (0.0, 1.5, -0.8)

    # 4. Orthographic Camera
    cam_data = bpy.data.cameras.new(name="StudioCamera")
    cam_data.type = 'ORTHO'
    cam_data.ortho_scale = 2.4
    cam_obj = bpy.data.objects.new(name="StudioCamera", object_data=cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.location = (0.0, -3.5, 0.0)
    cam_obj.rotation_euler = (math.radians(90), 0, 0)
    bpy.context.scene.camera = cam_obj

def create_smoked_glass_material(name="SmokedGlass"):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    nodes.clear()

    node_out = nodes.new(type='ShaderNodeOutputMaterial')
    node_bsdf = nodes.new(type='ShaderNodeBsdfPrincipled')
    node_bsdf.inputs['Base Color'].default_value = (0.04, 0.04, 0.05, 1.0)
    node_bsdf.inputs['Roughness'].default_value = 0.28
    node_bsdf.inputs['Metallic'].default_value = 0.1
    node_bsdf.inputs['IOR'].default_value = 1.45
    if 'Transmission Weight' in node_bsdf.inputs:
        node_bsdf.inputs['Transmission Weight'].default_value = 0.85
    elif 'Transmission' in node_bsdf.inputs:
        node_bsdf.inputs['Transmission'].default_value = 0.85

    mat.node_tree.links.new(node_bsdf.outputs['BSDF'], node_out.inputs['Surface'])
    return mat

def create_anodized_titanium_material(name="AnodizedTitanium"):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    nodes.clear()

    node_out = nodes.new(type='ShaderNodeOutputMaterial')
    node_bsdf = nodes.new(type='ShaderNodeBsdfPrincipled')
    node_bsdf.inputs['Base Color'].default_value = (0.08, 0.08, 0.09, 1.0) # #151517
    node_bsdf.inputs['Roughness'].default_value = 0.35
    node_bsdf.inputs['Metallic'].default_value = 0.95

    mat.node_tree.links.new(node_bsdf.outputs['BSDF'], node_out.inputs['Surface'])
    return mat

def build_mercury_orb():
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.75, segments=32, ring_count=24)
    orb = bpy.context.active_object
    orb.name = "MercuryOrb"
    bpy.ops.object.shade_smooth()
    mat = create_anodized_titanium_material("MercuryLiquid")
    orb.data.materials.append(mat)
    return orb

def main():
    out_dir = os.path.join(os.getcwd(), "dist", "3d")
    os.makedirs(out_dir, exist_ok=True)

    print("=== noir-island: Blender Studio Automation Initialized ===")
    reset_scene()
    setup_render_engine(res=192)
    setup_studio_lighting()

    orb = build_mercury_orb()
    out_file = os.path.join(out_dir, "mercury_orb.png")
    bpy.context.scene.render.filepath = out_file
    bpy.ops.render.render(write_still=True)
    print(f"Rendered studio preview to: {out_file}")

if __name__ == "__main__":
    main()
