"""Named settings for every illustration. Change a size here, never inside a scene.

The picture is a drawn scene on the left and a large cream text panel on the right. The panel is
sized for a phone: its text stays this large, and a scene never gets a smaller panel to fit more
words. A fixed setting, not a per-picture choice.
"""

# Canvas (pixels). Exported JPGs are 1670 px wide.
W, H = 1600, 900
EXPORT_WIDTH = 1670

# Scene: the drawn part. It fills the canvas behind the panel; this is the width left visible.
PANEL_X = 945
SCENE_WIDTH = PANEL_X

# Scene scale: one multiplier for everything drawn in the scene (people, bicycles, trees, cars,
# carts, the shelter). 1 is the approved size; the panel and the canvas never change with it.
SCENE_SCALE = 1

# Text panel
PANEL_W = 620
TITLE_SIZE = 66
TITLE_LINE = 80
BULLET_SIZE = 44
BULLET_LINE = 74
PANEL_PAD = 40          # inner padding on the left
PANEL_RIGHT_MARGIN = 24 # text may not come closer than this to the panel's right edge
BULLET_INDENT = 48      # bullet text starts this far in from the panel's left edge
PANEL_MAX_HEIGHT = H - 80

# The card overlays a date badge on an event's picture, top left. Measured on the live events page
# at desktop width (the narrowest card, so the largest share of the picture): 12 px in from each
# edge and 64 px square, about 26% of the width and 45% of the height. In canvas pixels, left,
# top, right, bottom, with a little to spare.
CLEAR_ZONE = (0, 0, 420, 420)
# The pictures of events: nothing of the drawn scene may reach into CLEAR_ZONE (build.py checks).
# Posts have no badge, so their scenes are not listed here and use the whole canvas.
EVENT_SCENES = ("marimba", "workshop", "nutcracker", "countdown", "book_sale", "pathways", "atmosphere", "needtobreathe", "candle_trail", "physics_show", "community_dinner", "garver_birthday", "mlk_observance", "grants_due", "friends_meeting", "puzzlepalooza")
# How an event's scene is drawn so it clears the badge: scaled by this, anchored at the bottom
# right corner of the scene, which moves it down and to the right, away from the badge.
EVENT_SCENE_SCALE = 0.72

# Line work
OUTLINE_WIDTH = 3

# Palette
NAVY = "#1f2a44"; MINT = "#e6f0e6"; HILL1 = "#d6e8d1"; HILL2 = "#c6ddc0"
GROUND = "#cfe3c9"; GROUND2 = "#bcd6b4"
CREAM = "#f5ede1"; GREEN = "#2f7a3f"; RED = "#d9532f"; BLUE = "#4f8fc0"
TAN = "#d9b27c"; YEL = "#f2b632"; GLASS = "#bcd9e8"; BROWN = "#a8714f"

# Skin tones for people, lightest first. A crowd mixes the lighter and the darker ones about evenly.
SKIN_LIGHTEST = "#f0d6b0"; SKIN_LIGHT = "#d09a73"; SKIN_MID = "#b9825c"; SKIN_DARK = "#a8714f"; SKIN_DARKEST = "#8d5a3b"

# Colours more than one scene uses, named by what they look like
# Hair, and browns near it
ESPRESSO = "#2a1d17"; CHESTNUT = "#5a3524"; UMBER = "#6b4b3a"; HAZEL = "#8a5a2b"; SANDY = "#c98f4a"; ASH = "#8d9099"; FROST = "#cfd2d8"
# Clothes
PINE = "#3f7f6b"; DENIM = "#4f6fb0"; BERRY = "#8a3f6e"; MOSS = "#5d7a4a"; MUSTARD = "#e0a030"; VIOLET = "#7d5ba6"; CARROT = "#e8772e"; FERN = "#3a9a5c"; JEANS = "#2b3556"
# Trees and leaves, light to dark; a golden yellow, a strong red and a copper brown; dark shoes
TREE_PALE = "#7fb877"; TREE_GREEN = "#6fae6c"; TREE_DARK = "#4f8e56"; GOLDEN = "#e8b83b"; CRIMSON = "#c0392b"; COPPER = "#b5652a"; SHOE = "#2b2b36"
# Things: metal, cloth and its folds, paper, cut wood, a wooden handle
SILVER = "#c9d0dc"; LINEN = "#f7f1e6"; LINEN_FOLD = "#dccfb8"; PAPER = "#fffaf0"; CUT_WOOD = "#f0d9b0"; HANDLE = "#c9a06a"
# Rooms: a grey floor, the library's wall, light wood with its seams and its edge
FLOOR_GREY = "#8f949c"; LIBRARY_WALL = "#e9e3d6"; LIGHT_WOOD = "#d9ae74"; LIGHT_WOOD2 = "#c39255"; LIGHT_WOOD3 = "#b98554"
# Food: mashed potatoes, green vegetables, pie crust and biscuits, roast meat
MASHED = "#f7e9bd"; GREENS = "#5f8f4a"; PIE_CRUST = "#dba45c"; ROAST = "#c9782f"

# Rules the build checks by itself (checks.py). Parts register what they draw (parts.place), and
# these named values decide what fails. Change one here, never in a scene.
#
# Real size each kind of part stands for, in metres, as a (smallest, largest) range of the one
# dimension the part measures (people and trees their height, cars and trucks their length, and so
# on). A scene has one scale if some pixels-per-metre fits every part in it at once.
REAL_SIZE_M = {
    "person": (1.5, 1.95), "child": (1.0, 1.5), "car": (4.0, 5.3), "cart": (0.95, 1.2),
    "bike": (1.5, 2.0), "tree": (3, 22), "building": (3, 14), "bin": (1.0, 2.6), "bed": (0.3, 0.8),
    "figure": (1.2, 2.2), "table": (1.0, 3.0), "wall calendar": (0.3, 1.2), "bag": (0.3, 0.8), "crate": (0.25, 0.6), "deck": (0.3, 0.9), "guitar": (0.85, 1.2), "drum": (0.45, 0.7), "bus": (9.0, 14.0), "road sign": (2.0, 9.0), "cut tree": (1.2, 2.6), "truck back": (2.3, 2.6),
}
# The safe area: nothing registered comes closer to an edge than this, and nothing runs behind the panel.
SAFE_MARGIN = 40
# Largest empty band across the safe area, as a share of its width or height. Beyond it the
# content is not balanced in its frame.
DEAD_BAND_MAX = 0.20
# Kinds that do not fill a frame: a calendar page floating in empty sky is a label, not content.
# Bleeding surfaces count toward balance only when their kind is a building (a facade rising out of
# the frame is the scene); the road and the ground never do.
LABEL_KINDS = ("calendar",)
FILLING_BLEED_KINDS = ("building",)
# The focal subject is at least this share of the safe area and of its height, and is never a person
# or a tree. A subject that lies low under open sky, or is a small thing in a big frame, fails.
FOCAL_MIN_SHARE = 0.25
FOCAL_MIN_HEIGHT = 0.30
# A focal group (a moment made of several parts) qualifies by its largest part, which is itself at least
# this share of the safe area, not by the box around all of them.
FOCAL_LEAD_SHARE = 0.10
# Layouts count as repeated at this overlap (0 to 1) of what sits where, on a 6 by 4 grid.
LAYOUT_REPEAT_MAX = 0.5
# Scenes of one real place that may share a layout, as tuples of scene names.
SAME_PLACE = ()
# Pictures drawn before these rules. The checks skip them until one is redrawn, then its name leaves
# this list. `build --audit` shows what each would fail.
PRE_RULES_SCENES = (
    "school", "signal", "siren", "police", "trash", "leaves", "winter", "parking", "marimba",
    "workshop", "thanksgiving", "dropoff", "youth",
)

# Text inside a part (calendar page, sign board): its ink is centred in the area meant for it within
# this share of the area's width and height, and keeps at least TEXT_MIN_PAD of the area's shorter
# side clear of every edge of that area.
TEXT_CENTER_TOL = 0.03
TEXT_MIN_PAD = 0.08

# Lettering that is part of a place (a building's sign, a notice on its door) must stay readable on a
# phone: the picture is shown PHONE_WIDTH pixels wide there, and a line's capitals must then be at
# least MIN_LETTERING_PHONE_PX tall.
PHONE_WIDTH = 360
MIN_LETTERING_PHONE_PX = 7
# Decorative overlays that sit on top of a scene (the calendar page). One may not overlap a building
# or the focal subject: a floating object over a real facade looks like a mistake.
OVERLAY_KINDS = ("calendar",)
