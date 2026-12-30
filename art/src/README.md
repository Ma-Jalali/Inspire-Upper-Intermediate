# The Library's pictures

Every picture in `art/lib` is a small 3D scene, written in Python for Blender.

- `kit.py`: shapes, materials, lights, people and other things the scenes share
- `scenes_*.py`: one function for each picture; the names are the file names in `art/lib`
- `run.py`: draws them (`pip install bpy pillow`, then `OUT=out python run.py --full rope fridge`)

Then save each PNG as WebP (stories 480 px wide, the others 560 px, quality 84) in `art/lib`, and add a new one to
the list in `art/profile-art.js` with the title it belongs to.
