"""blender -b --factory-startup -P encode.py -- PNG_DIR OUT.mp4   (H.264, crf 14, yuv420p, 30 fps, no audio)"""
import bpy, glob, os, sys
src, out = sys.argv[sys.argv.index('--') + 1:]; fs = sorted(glob.glob(src + '/f*.png')); s = bpy.context.scene
ed = s.sequence_editor or s.sequence_editor_create(); st = ed.strips.new_image('i', fs[0], 1, 1, fit_method='ORIGINAL')
for f in fs[1:]: st.elements.append(os.path.basename(f))
st.right_handle = 1 + len(fs) if hasattr(st, 'right_handle') else None
r = s.render; r.resolution_x, r.resolution_y, r.resolution_percentage, r.fps = 1080, 1920, 100, 30; s.frame_start, s.frame_end = 1, len(fs)
s.view_settings.view_transform = 'Standard'; r.image_settings.media_type = 'VIDEO'; r.image_settings.file_format = 'FFMPEG'
f = r.ffmpeg; f.format = 'MPEG4'; f.codec = 'H264'; f.constant_rate_factor = 'CUSTOM'; f.custom_constant_rate_factor = 14; f.ffmpeg_preset = 'BEST'; f.gopsize = 30; f.audio_codec = 'NONE'
r.use_file_extension = False; r.filepath = os.path.abspath(out); bpy.ops.render.render(animation=True); print('ENCODED', out, len(fs))
