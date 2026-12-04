"""Reference data: airports and airlines.

Airport names, codes, coordinates and time zones are real.
`cong` (typical congestion 0-100) and `cap` (approximate movements per hour the
airport handles comfortably) are project estimates used by the prototype models.
"""

AIRPORTS = [
    # India
    dict(iata="HYD", icao="VOHS", name="Rajiv Gandhi International Airport", city="Hyderabad", country="India", lat=17.2403, lon=78.4294, cong=72, cap=40, tz=330),
    dict(iata="DEL", icao="VIDP", name="Indira Gandhi International Airport", city="Delhi", country="India", lat=28.5562, lon=77.1000, cong=90, cap=75, tz=330),
    dict(iata="BOM", icao="VABB", name="Chhatrapati Shivaji Maharaj International Airport", city="Mumbai", country="India", lat=19.0896, lon=72.8656, cong=88, cap=46, tz=330),
    dict(iata="BLR", icao="VOBL", name="Kempegowda International Airport", city="Bengaluru", country="India", lat=13.1986, lon=77.7066, cong=80, cap=55, tz=330),
    dict(iata="MAA", icao="VOMM", name="Chennai International Airport", city="Chennai", country="India", lat=12.9941, lon=80.1709, cong=68, cap=36, tz=330),
    dict(iata="CCU", icao="VECC", name="Netaji Subhas Chandra Bose International Airport", city="Kolkata", country="India", lat=22.6547, lon=88.4467, cong=64, cap=34, tz=330),
    dict(iata="AMD", icao="VAAH", name="Sardar Vallabhbhai Patel International Airport", city="Ahmedabad", country="India", lat=23.0772, lon=72.6347, cong=55, cap=26, tz=330),
    dict(iata="PNQ", icao="VAPO", name="Pune Airport", city="Pune", country="India", lat=18.5821, lon=73.9197, cong=52, cap=18, tz=330),
    dict(iata="COK", icao="VOCI", name="Cochin International Airport", city="Kochi", country="India", lat=10.1520, lon=76.4019, cong=50, cap=24, tz=330),
    dict(iata="GOI", icao="VOGO", name="Dabolim Airport", city="Goa", country="India", lat=15.3808, lon=73.8314, cong=46, cap=16, tz=330),
    dict(iata="JAI", icao="VIJP", name="Jaipur International Airport", city="Jaipur", country="India", lat=26.8242, lon=75.8122, cong=44, cap=16, tz=330),
    dict(iata="LKO", icao="VILK", name="Chaudhary Charan Singh International Airport", city="Lucknow", country="India", lat=26.7606, lon=80.8893, cong=48, cap=18, tz=330),
    dict(iata="GAU", icao="VEGT", name="Lokpriya Gopinath Bordoloi International Airport", city="Guwahati", country="India", lat=26.1061, lon=91.5859, cong=47, cap=16, tz=330),
    dict(iata="TRV", icao="VOTV", name="Thiruvananthapuram International Airport", city="Thiruvananthapuram", country="India", lat=8.4821, lon=76.9201, cong=40, cap=14, tz=330),
    # International
    dict(iata="DXB", icao="OMDB", name="Dubai International Airport", city="Dubai", country="UAE", lat=25.2532, lon=55.3657, cong=92, cap=70, tz=240, hub="EK"),
    dict(iata="AUH", icao="OMAA", name="Zayed International Airport", city="Abu Dhabi", country="UAE", lat=24.4330, lon=54.6511, cong=64, cap=40, tz=240, hub="EY"),
    dict(iata="DOH", icao="OTHH", name="Hamad International Airport", city="Doha", country="Qatar", lat=25.2731, lon=51.6081, cong=78, cap=55, tz=180, hub="QR"),
    dict(iata="JED", icao="OEJN", name="King Abdulaziz International Airport", city="Jeddah", country="Saudi Arabia", lat=21.6796, lon=39.1565, cong=70, cap=45, tz=180, hub="SV"),
    dict(iata="IST", icao="LTFM", name="Istanbul Airport", city="Istanbul", country="Türkiye", lat=41.2753, lon=28.7519, cong=83, cap=80, tz=180, hub="TK"),
    dict(iata="LHR", icao="EGLL", name="Heathrow Airport", city="London", country="United Kingdom", lat=51.4700, lon=-0.4543, cong=90, cap=88, tz=60, hub="BA"),
    dict(iata="CDG", icao="LFPG", name="Charles de Gaulle Airport", city="Paris", country="France", lat=49.0097, lon=2.5479, cong=84, cap=80, tz=120, hub="AF"),
    dict(iata="FRA", icao="EDDF", name="Frankfurt Airport", city="Frankfurt", country="Germany", lat=50.0379, lon=8.5622, cong=82, cap=76, tz=120, hub="LH"),
    dict(iata="JFK", icao="KJFK", name="John F. Kennedy International Airport", city="New York", country="United States", lat=40.6413, lon=-73.7781, cong=86, cap=70, tz=-240, hub="AA"),
    dict(iata="SFO", icao="KSFO", name="San Francisco International Airport", city="San Francisco", country="United States", lat=37.6213, lon=-122.3790, cong=76, cap=60, tz=-420, hub="UA"),
    dict(iata="SIN", icao="WSSS", name="Singapore Changi Airport", city="Singapore", country="Singapore", lat=1.3644, lon=103.9915, cong=80, cap=66, tz=480, hub="SQ"),
    dict(iata="KUL", icao="WMKK", name="Kuala Lumpur International Airport", city="Kuala Lumpur", country="Malaysia", lat=2.7456, lon=101.7072, cong=66, cap=56, tz=480, hub="MH"),
    dict(iata="BKK", icao="VTBS", name="Suvarnabhumi Airport", city="Bangkok", country="Thailand", lat=13.6900, lon=100.7501, cong=79, cap=64, tz=420, hub="TG"),
    dict(iata="HKG", icao="VHHH", name="Hong Kong International Airport", city="Hong Kong", country="Hong Kong", lat=22.3080, lon=113.9185, cong=77, cap=68, tz=480, hub="CX"),
    dict(iata="HND", icao="RJTT", name="Tokyo Haneda Airport", city="Tokyo", country="Japan", lat=35.5494, lon=139.7798, cong=85, cap=80, tz=540, hub="NH"),
    dict(iata="SYD", icao="YSSY", name="Sydney Kingsford Smith Airport", city="Sydney", country="Australia", lat=-33.9399, lon=151.1753, cong=70, cap=50, tz=660, hub="QF"),
]
AP = {a["iata"]: a for a in AIRPORTS}

# ot = on-time rate (project estimate), pf = price factor, w = how often it appears in results
AIRLINES = {
    "6E": dict(name="IndiGo", ot=.84, pf=1.00, col="#1A3D8F", dom=True, intl_max=5200, w=5),
    "AI": dict(name="Air India", ot=.72, pf=1.12, col="#C8102E", dom=True, intl_max=20000, w=3),
    "QP": dict(name="Akasa Air", ot=.86, pf=.97, col="#E05A1E", dom=True, intl_max=4000, w=2),
    "IX": dict(name="Air India Express", ot=.75, pf=.92, col="#B4005A", dom=True, intl_max=4500, w=2),
    "SG": dict(name="SpiceJet", ot=.66, pf=.90, col="#D7192D", dom=True, intl_max=3500, w=1),
    "EK": dict(name="Emirates", ot=.83, pf=1.25, col="#B8860B", hub="DXB", w=4),
    "QR": dict(name="Qatar Airways", ot=.85, pf=1.22, col="#5C0632", hub="DOH", w=4),
    "EY": dict(name="Etihad Airways", ot=.82, pf=1.15, col="#8C6D3F", hub="AUH", w=2),
    "SV": dict(name="Saudia", ot=.80, pf=1.05, col="#006C35", hub="JED", w=1),
    "TK": dict(name="Turkish Airlines", ot=.78, pf=1.08, col="#C70A0C", hub="IST", w=3),
    "BA": dict(name="British Airways", ot=.74, pf=1.30, col="#075AAA", hub="LHR", w=2),
    "AF": dict(name="Air France", ot=.77, pf=1.28, col="#002157", hub="CDG", w=2),
    "LH": dict(name="Lufthansa", ot=.73, pf=1.27, col="#05164D", hub="FRA", w=2),
    "AA": dict(name="American Airlines", ot=.76, pf=1.30, col="#0078D2", hub="JFK", w=2),
    "UA": dict(name="United Airlines", ot=.78, pf=1.30, col="#005DAA", hub="SFO", w=2),
    "SQ": dict(name="Singapore Airlines", ot=.87, pf=1.25, col="#F0AB00", hub="SIN", w=3),
    "MH": dict(name="Malaysia Airlines", ot=.82, pf=1.05, col="#00539B", hub="KUL", w=1),
    "TG": dict(name="Thai Airways", ot=.79, pf=1.08, col="#4B2A7B", hub="BKK", w=2),
    "CX": dict(name="Cathay Pacific", ot=.84, pf=1.22, col="#006564", hub="HKG", w=2),
    "NH": dict(name="ANA", ot=.88, pf=1.28, col="#13448F", hub="HND", w=2),
    "QF": dict(name="Qantas", ot=.80, pf=1.30, col="#E40000", hub="SYD", w=2),
}
for _code, _al in AIRLINES.items():
    _al["code"] = _code

CONNECT_HUBS = ["EK", "QR", "TK", "SQ", "LH", "EY", "AF", "CX"]
DOMESTIC_HUBS = ["DEL", "BOM", "BLR", "HYD"]

# ICAO 3-letter callsign prefix -> airline (used for live ADS-B flights)
ICAO_TO_IATA = {"IGO": "6E", "AIC": "AI", "AKJ": "QP", "AXB": "IX", "SEJ": "SG", "UAE": "EK", "QTR": "QR",
                "ETD": "EY", "SVA": "SV", "THY": "TK", "BAW": "BA", "AFR": "AF", "DLH": "LH", "AAL": "AA",
                "UAL": "UA", "SIA": "SQ", "MAS": "MH", "THA": "TG", "CPA": "CX", "ANA": "NH", "QFA": "QF"}
ICAO_EXTRA = {"FDB": ("FZ", "flydubai", "#1C3F94"), "ABY": ("G9", "Air Arabia", "#E5202E"), "GFA": ("GF", "Gulf Air", "#7A6A3A"),
              "OMA": ("WY", "Oman Air", "#8C7A4B"), "KAC": ("KU", "Kuwait Airways", "#1B4F9C"), "ALK": ("UL", "SriLankan Airlines", "#1B3D7A"),
              "BBC": ("BG", "Biman Bangladesh", "#0B6E3A"), "DAL": ("DL", "Delta Air Lines", "#003366"), "JAL": ("JL", "Japan Airlines", "#C8102E"),
              "KAL": ("KE", "Korean Air", "#2E7DC2"), "CCA": ("CA", "Air China", "#C8102E"), "CES": ("MU", "China Eastern", "#1C3F94"),
              "CSN": ("CZ", "China Southern", "#0F75BC"), "EVA": ("BR", "EVA Air", "#0A7A4B"), "ETH": ("ET", "Ethiopian Airlines", "#2E8540"),
              "KLM": ("KL", "KLM", "#00A1DE"), "VIR": ("VS", "Virgin Atlantic", "#C8102E"), "RYR": ("FR", "Ryanair", "#073590"),
              "EZY": ("U2", "easyJet", "#FF6600"), "SWR": ("LX", "Swiss", "#C8102E"), "ACA": ("AC", "Air Canada", "#C8102E"),
              "FDX": ("FX", "FedEx", "#4D148C"), "UPS": ("5X", "UPS Airlines", "#5B3A1A"), "AXM": ("AK", "AirAsia", "#E1001A"),
              "VJC": ("VJ", "VietJet Air", "#C8102E"), "PIA": ("PK", "Pakistan Intl", "#0B6E3A"), "AFL": ("SU", "Aeroflot", "#1B3D7A")}


def airline_from_callsign(call: str) -> dict:
    c = (call or "").upper().strip()
    p = c[:3]
    if not (len(c) >= 4 and p.isalpha() and c[3].isdigit()):
        return dict(code="✈", name="Private / unscheduled" if c else "Unknown operator", col="#5F6368", ot=.78)
    if p in ICAO_TO_IATA:
        return AIRLINES[ICAO_TO_IATA[p]]
    if p in ICAO_EXTRA:
        code, name, col = ICAO_EXTRA[p]
        return dict(code=code, name=name, col=col, ot=.78)
    return dict(code=p, name="Airline " + p, col="#5F6368", ot=.78)
