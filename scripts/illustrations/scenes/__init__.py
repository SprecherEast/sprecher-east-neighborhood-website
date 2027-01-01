"""Every scene, by name. A new scene is one function that returns SVG (backdrop, drawing, then a
`panel(...)` call) plus one line here."""
from .school import scene_school
from .signal import scene_intersection
from .siren import scene_siren
from .police import scene_police
from .street_days import scene_trash, scene_leaves
from .winter import scene_winter
from .parking import scene_parking
from .marimba import scene_marimba
from .workshop import scene_workshop
from .thanksgiving import scene_thanksgiving
from .dropoff import scene_dropoff
from .youth import scene_youth
from .library import scene_thanksgiving_library
from .unloading import scene_dropoff_unload
from .garden import scene_youth_garden
from .holidays import scene_holiday_curb
from .nutcracker import scene_nutcracker
from .countdown import scene_countdown
from .winter_hours import scene_winter_hours
from .booksale import scene_book_sale
from .library_holidays import scene_library_holidays
from .pathways import scene_pathways
from .sylvee_shows import scene_atmosphere, scene_needtobreathe
from .garver_market import scene_garver_arrival, scene_garver_market
from .holiday_trees import scene_tree_terrace, scene_tree_truck
from .candlelight_hike import scene_candle_trail
from .thanksgiving_table import scene_thanksgiving_bags, scene_thanksgiving_table
from .physics_show import scene_physics_show
from .mural import scene_mural
from .community_dinner import scene_community_dinner
from .garver_birthday import scene_garver_birthday
from .reading_bingo import scene_reading_bingo
from .mlk_observance import scene_mlk_observance
from .neighborhood_grants import scene_neighborhood_grants
from .grants_due import scene_grants_due
from .data_center import scene_data_center
from .friends_meeting import scene_friends_meeting
from .puzzlepalooza import scene_puzzlepalooza

SCENES = {
    "school": scene_school,
    "signal": scene_intersection,
    "siren": scene_siren,
    "police": scene_police,
    "trash": scene_trash,
    "leaves": scene_leaves,
    "winter": scene_winter,
    "parking": scene_parking,
    "marimba": scene_marimba,
    "workshop": scene_workshop,
    "thanksgiving": scene_thanksgiving,
    "dropoff": scene_dropoff,
    "youth": scene_youth,
    "thanksgiving_library": scene_thanksgiving_library,
    "dropoff_unload": scene_dropoff_unload,
    "youth_garden": scene_youth_garden,
    "holiday_curb": scene_holiday_curb,
    "nutcracker": scene_nutcracker,
    "countdown": scene_countdown,
    "winter_hours": scene_winter_hours,
    "book_sale": scene_book_sale,
    "library_holidays": scene_library_holidays,
    "pathways": scene_pathways,
    "atmosphere": scene_atmosphere,
    "needtobreathe": scene_needtobreathe,
    "garver_market": scene_garver_market,
    "garver_arrival": scene_garver_arrival,
    "tree_truck": scene_tree_truck,
    "tree_terrace": scene_tree_terrace,
    "candle_trail": scene_candle_trail,
    "thanksgiving_table": scene_thanksgiving_table,
    "thanksgiving_bags": scene_thanksgiving_bags,
    "physics_show": scene_physics_show,
    "mural": scene_mural,
    "community_dinner": scene_community_dinner,
    "garver_birthday": scene_garver_birthday,
    "reading_bingo": scene_reading_bingo,
    "mlk_observance": scene_mlk_observance,
    "neighborhood_grants": scene_neighborhood_grants,
    "grants_due": scene_grants_due,
    "data_center": scene_data_center,
    "friends_meeting": scene_friends_meeting,
    "puzzlepalooza": scene_puzzlepalooza,
}
