"""The neighborhood history page's picture, "How Sprecher East came to be": the Town of Blooming Grove
joining the City of Madison in three steps (the City's attachment page and the 2006 cooperative plan:
two phased attachments completed, the third set for the end of the Town).

Two equal blocks side by side, the Town on the left and the City on the right, sharing one edge. Equal
size is deliberate: no share of land is implied. Three identical pieces in one row, evenly spaced on one
centre line: two sit in the City block and one in the Town block, at its edge facing the City. Position,
not fill, outline or mark, carries "two done, one to come". Nothing else is drawn: no map shape, boundary,
arrow, flag, year or number (the panel carries the dates), no land use, building or landmark, and nothing
says where Sprecher East's own land lies. The content stays at least 8 percent from the top and bottom
so the link preview's crop keeps it."""
from ..parts import *
from .. import measure

_O = f'stroke="{NAVY}" stroke-width="{SW}" stroke-linejoin="round"'
BLOCK_W, BLOCK_TOP, BLOCK_BOTTOM = 420, 150, 750
EDGE_X = 472
TOWN_TONE, CITY_TONE = "#e3c89a", "#b7d3e6"
PIECE, PIECE_GAP, ROW_Y = 100, 180, 575
LABEL_SIZE = 44
LABEL_BASELINE, LABEL_LINE = 270, 90


def _block(x0, tone, label, lines):
    g = f'<rect x="{x0}" y="{BLOCK_TOP}" width="{BLOCK_W}" height="{BLOCK_BOTTOM - BLOCK_TOP}" fill="{tone}" {_O}/>'
    place("block", x0, BLOCK_TOP, x0 + BLOCK_W, BLOCK_BOTTOM, label=label)
    for k, line in enumerate(lines):
        # the area is moved so the first line of both blocks (and the second) share one baseline: the
        # font centres a line by its ink, and a descender (the y of "City", the g of "Grove") would lift it
        _, t, _, bt = measure.ink_box(line, LABEL_SIZE, "bold")
        cy = LABEL_BASELINE + k * LABEL_LINE + (t + bt) / 2
        g += text_in(line, (x0 + 10, cy - LABEL_LINE / 2, x0 + BLOCK_W - 10, cy + LABEL_LINE / 2), LABEL_SIZE, role="lettering")
    return g


def _pieces(xs):
    g = ""
    for x in xs:
        g += f'<rect x="{x}" y="{ROW_Y - PIECE / 2}" width="{PIECE}" height="{PIECE}" fill="{CREAM}" {_O}/>'
        place("piece", x, ROW_Y - PIECE / 2, x + PIECE, ROW_Y + PIECE / 2, label="piece")
    return g


def scene_history():
    b = f'<rect width="{W}" height="{H}" fill="{MINT}"/>'
    b += _block(EDGE_X - BLOCK_W, TOWN_TONE, "Town of Blooming Grove", ("Town of", "Blooming Grove"))
    b += _block(EDGE_X, CITY_TONE, "City of Madison", ("City of", "Madison"))
    first = EDGE_X - 32 - PIECE  # the Town's piece sits at its edge facing the City; the next two are in the City
    b = focal_group(b, "the two blocks", 2)
    b += _pieces([first + i * PIECE_GAP for i in range(3)])
    b += panel(["Key dates"], ["1998: City plan", "2006: Town-City plan", "Dec. 2015: step 1", "Dec. 2020: step 2", "Oct. 31, 2027: end"])
    return b
