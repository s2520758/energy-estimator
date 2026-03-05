export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  
  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  const { postcode } = req.query;
  if (!postcode) {
    return res.status(400).json({ error: "postcode required" });
  }

  const EPC_EMAIL = process.env.EPC_EMAIL;
  const EPC_API_KEY = process.env.EPC_API_KEY;
  const token = Buffer.from(`${EPC_EMAIL}:${EPC_API_KEY}`).toString("base64");

  const ADJUSTMENTS = { GAS: 1.91, ELEC: 1.65 };

  try {
    const response = await fetch(
      `https://epc.opendatacommunities.org/api/v1/domestic/search?postcode=${encodeURIComponent(postcode)}&size=30`,
      {
        headers: {
          Accept: "application/json",
          Authorization: `Basic ${token}`,
        },
      }
    );

    if (!response.ok) {
      return res.status(500).json({ error: `EPC API error: ${response.status}` });
    }

    const data = await response.json();
    const results = [];

    for (const row of data.rows || []) {
      const heating = parseInt(row["heating-cost-current"]) || 0;
      const hotWater = parseInt(row["hot-water-cost-current"]) || 0;
      const lighting = parseInt(row["lighting-cost-current"]) || 0;
      const mainFuel = (row["main-fuel"] || "").toLowerCase();
      const isGas = mainFuel.includes("gas");
      const heatedRooms = parseInt(row["number-heated-rooms"]) || 5;
      const fuelAdj = isGas ? ADJUSTMENTS.GAS : ADJUSTMENTS.ELEC;
      const baseAnnual = (heating + hotWater) * fuelAdj + lighting * ADJUSTMENTS.ELEC;
      const baseMonthly = Math.round(baseAnnual / 12);

      results.push({
        address: row.address1 || "",
        postcode: row.postcode || "",
        propertyType: row["property-type"] || "",
        builtForm: row["built-form"] || "",
        totalFloorArea: parseInt(row["total-floor-area"]) || 0,
        epcRating: row["current-energy-rating"] || "",
        mainFuel: row["main-fuel"] || "",
        heatingSystem: row["mainheat-description"] || "",
        heatingCostEPC: heating,
        hotWaterCostEPC: hotWater,
        lightingCostEPC: lighting,
        heatedRooms,
        lodgementDate: row["lodgement-date"] || "",
        isGas,
        baseMonthlyEstimate: baseMonthly,
      });
    }

    return res.status(200).json({ postcode, count: results.length, results });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
