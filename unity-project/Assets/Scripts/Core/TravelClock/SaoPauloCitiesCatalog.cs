using System;
using System.Collections.Generic;

namespace FreedomHome.Core.TravelClock
{
    [Serializable]
    public sealed class CityInfo
    {
        public string id;
        public string name;
        public string regionTag;
        public double latitude;
        public double longitude;
        public double approxHeight;
        public bool requiresHighMechanics;

        public CityInfo(string id, string name, string regionTag, double lat, double lon, double height, bool requiresHighMechanics = false)
        {
            this.id = id;
            this.name = name;
            this.regionTag = regionTag;
            latitude = lat;
            longitude = lon;
            approxHeight = height;
            this.requiresHighMechanics = requiresHighMechanics;
        }
    }

    public static class SaoPauloCitiesCatalog
    {
        public static readonly List<CityInfo> Cities = new List<CityInfo>
        {
            new CityInfo("sao-paulo", "São Paulo", "Capital • Av. Paulista", -23.561140, -46.655640, 815.0),
            new CityInfo("campos-do-jordao", "Campos do Jordão", "Serra da Mantiqueira", -22.739444, -45.591389, 1628.0, true),
            new CityInfo("santos", "Santos", "Litoral Sul • Orla", -23.966800, -46.333800, 12.0),
            new CityInfo("campinas", "Campinas", "Interior • Lagoa do Taquaral", -22.874600, -47.049600, 685.0),
            new CityInfo("ubatuba", "Ubatuba", "Litoral Norte • Praias", -23.433900, -45.083900, 14.0, true),
            new CityInfo("brotas", "Brotas", "Interior • Cachoeiras", -22.283900, -48.126700, 647.0),
            new CityInfo("holambra", "Holambra", "Interior • Cidade das Flores", -22.632700, -47.056600, 600.0),
            new CityInfo("serra-negra", "Serra Negra", "Circuito das Águas", -22.612200, -46.700300, 925.0, true),
            new CityInfo("sao-jose-dos-campos", "São José dos Campos", "Vale do Paraíba", -23.189600, -45.884100, 600.0),
            new CityInfo("atibaia", "Atibaia", "Serra • Pedra Grande", -23.117100, -46.556300, 803.0),
            new CityInfo("sorocaba", "Sorocaba", "Interior Paulista", -23.501500, -47.452600, 601.0),
            new CityInfo("ribeirao-preto", "Ribeirão Preto", "Nordeste Paulista", -21.177500, -47.810300, 546.0),
            new CityInfo("cunha", "Cunha", "Serra do Mar • Lavandário", -23.074700, -44.959700, 950.0, true),
            new CityInfo("ilhabela", "Ilhabela", "Litoral Norte • Balsa", -23.816900, -45.371100, 15.0)
        };

        public static CityInfo FindById(string id)
        {
            foreach (var c in Cities)
            {
                if (c.id == id) return c;
            }
            return Cities[0];
        }
    }
}
