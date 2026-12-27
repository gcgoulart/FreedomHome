using System;
using FreedomHome.Core;
using FreedomHome.Core.TravelClock;
using UnityEngine;
using UnityEngine.UI;

namespace FreedomHome.UI
{
    /// <summary>
    /// Responsive Portrait & Landscape Mobile HUD for Galaxy S25 Plus (19.5:9 + Safe Area).
    /// Covers Phase 1: Start-City Picker (SP), Finance Vault (2 wallets), Real Routes (ORS + UTC), Fuel/Workshop.
    /// </summary>
    public sealed class FreedomHomeHUD : MonoBehaviour
    {
        public FreedomHomeGameManager gameManager;

        private CanvasScaler _canvasScaler;
        private GridLayoutGroup _startCityGrid;
        private GridLayoutGroup _routesGrid;
        private RectTransform _safeAreaRoot;
        private Text _topCityText;
        private Text _roadCoinsText;
        private Text _workshopTokensText;
        private Text _fuelText;
        private Text _mechanicsText;
        private Text _timeBtnLabel;
        private Text _tiltBtnLabel;

        private GameObject _tripBanner;
        private Text _tripBannerText;
        private Text _tripSpeedLabel;

        private GameObject _toastObj;
        private Text _toastText;
        private float _toastTimer;

        private GameObject _startCityModal;
        private GameObject _vaultPanel;
        private Text _vaultSummaryText;
        private GameObject _routesPanel;
        private Text _routePreviewText;
        private Button _startTripButton;

        private Rect _lastSafeArea;
        private Vector2Int _lastScreenSize;
        private Font _font;

        private static readonly Color PanelBg = new Color(0.08f, 0.10f, 0.14f, 0.88f);
        private static readonly Color CardBg = new Color(0.13f, 0.16f, 0.22f, 0.94f);
        private static readonly Color AmberAccent = new Color(0.95f, 0.67f, 0.24f, 1f);
        private static readonly Color EmeraldAccent = new Color(0.24f, 0.72f, 0.52f, 1f);
        private static readonly Color SkyAccent = new Color(0.28f, 0.58f, 0.88f, 1f);
        private static readonly Color StormAccent = new Color(0.55f, 0.44f, 0.72f, 1f);
        private static readonly Color TextMain = new Color(0.96f, 0.96f, 0.95f, 1f);
        private static readonly Color TextMuted = new Color(0.74f, 0.78f, 0.84f, 1f);

        private void Start()
        {
            _font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
            if (_font == null) _font = Font.CreateDynamicFontFromOSFont("Arial", 24);

            BuildUI();

            if (gameManager != null)
            {
                gameManager.OnStateUpdated += RefreshUI;
                gameManager.OnToastMessage += ShowToast;
            }

            ApplySafeArea();
            RefreshUI();
        }

        private void Update()
        {
            if (_lastSafeArea != Screen.safeArea || _lastScreenSize.x != Screen.width || _lastScreenSize.y != Screen.height)
            {
                ApplySafeArea();
            }

            if (_toastTimer > 0f)
            {
                _toastTimer -= Time.deltaTime;
                if (_toastTimer <= 0f && _toastObj != null) _toastObj.SetActive(false);
            }
        }

        public void ShowToast(string message)
        {
            if (_toastObj == null || _toastText == null) return;
            _toastText.text = message;
            _toastObj.SetActive(true);
            _toastTimer = 5.5f;
        }

        private void BuildUI()
        {
            var canvasGo = new GameObject("FreedomHome_Canvas");
            canvasGo.transform.SetParent(transform, false);
            var canvas = canvasGo.AddComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            canvas.sortingOrder = 10;

            _canvasScaler = canvasGo.AddComponent<CanvasScaler>();
            _canvasScaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            _canvasScaler.referenceResolution = new Vector2(1080f, 1920f);
            _canvasScaler.matchWidthOrHeight = 0f;

            canvasGo.AddComponent<GraphicRaycaster>();

            var safeGo = new GameObject("SafeAreaRoot");
            safeGo.transform.SetParent(canvasGo.transform, false);
            _safeAreaRoot = safeGo.AddComponent<RectTransform>();
            Stretch(_safeAreaRoot);

            BuildTopBar(_safeAreaRoot);
            BuildTripBanner(_safeAreaRoot);
            BuildToast(_safeAreaRoot);
            BuildBottomDock(_safeAreaRoot);
            BuildVaultPanel(_safeAreaRoot);
            BuildRoutesPanel(_safeAreaRoot);
            BuildStartCityModal(_safeAreaRoot);
        }

        private void BuildTopBar(RectTransform parent)
        {
            var bar = CreatePanel("TopBar", parent, PanelBg);
            var rt = bar.GetComponent<RectTransform>();
            rt.anchorMin = new Vector2(0f, 1f);
            rt.anchorMax = new Vector2(1f, 1f);
            rt.pivot = new Vector2(0.5f, 1f);
            rt.offsetMin = new Vector2(14f, -112f);
            rt.offsetMax = new Vector2(-14f, -12f);

            var vLayout = bar.AddComponent<VerticalLayoutGroup>();
            vLayout.padding = new RectOffset(16, 16, 8, 8);
            vLayout.spacing = 4;
            vLayout.childControlWidth = true;
            vLayout.childControlHeight = true;

            // Row 1: City + Time Mode + Tilt-Shift
            var row1 = CreateRow("Row1", bar.transform, 38f);
            _topCityText = CreateText("CityLabel", row1.transform, "São Paulo • SP", 22, FontStyle.Bold, TextMain, TextAnchor.MiddleLeft);
            AddFlex(_topCityText.gameObject, 2f);

            var timeBtn = CreateButton("TimeBtn", row1.transform, "Pôr do Sol", CardBg, TextMain, 16, () =>
            {
                if (gameManager != null && gameManager.atmosphere != null)
                {
                    gameManager.atmosphere.CycleMode();
                    RefreshUI();
                }
            });
            _timeBtnLabel = timeBtn.GetComponentInChildren<Text>();
            AddFixedWidth(timeBtn.gameObject, 155f);

            var tiltBtn = CreateButton("TiltBtn", row1.transform, "Maquete: Off", CardBg, TextMuted, 15, () =>
            {
                if (gameManager != null && gameManager.atmosphere != null)
                {
                    gameManager.atmosphere.ToggleTiltShift();
                    RefreshUI();
                }
            });
            _tiltBtnLabel = tiltBtn.GetComponentInChildren<Text>();
            AddFixedWidth(tiltBtn.gameObject, 135f);

            // Row 2: Two Wallets + Fuel + Mechanics
            var row2 = CreateRow("Row2", bar.transform, 36f);
            _roadCoinsText = CreateText("RoadCoins", row2.transform, "Estrada: R$ 250", 17, FontStyle.Bold, AmberAccent, TextAnchor.MiddleLeft);
            AddFlex(_roadCoinsText.gameObject, 1.2f);
            _workshopTokensText = CreateText("WorkshopTokens", row2.transform, "Oficina: R$ 150", 17, FontStyle.Bold, EmeraldAccent, TextAnchor.MiddleLeft);
            AddFlex(_workshopTokensText.gameObject, 1.2f);
            _fuelText = CreateText("Fuel", row2.transform, "Tanque: 61%", 16, FontStyle.Normal, TextMain, TextAnchor.MiddleRight);
            AddFlex(_fuelText.gameObject, 1f);
            _mechanicsText = CreateText("Mechanics", row2.transform, "Mecânica: 88%", 16, FontStyle.Normal, TextMain, TextAnchor.MiddleRight);
            AddFlex(_mechanicsText.gameObject, 1f);
        }

        private void BuildTripBanner(RectTransform parent)
        {
            _tripBanner = CreatePanel("TripBanner", parent, new Color(0.10f, 0.17f, 0.26f, 0.92f));
            var rt = _tripBanner.GetComponent<RectTransform>();
            rt.anchorMin = new Vector2(0f, 1f);
            rt.anchorMax = new Vector2(1f, 1f);
            rt.pivot = new Vector2(0.5f, 1f);
            rt.offsetMin = new Vector2(14f, -172f);
            rt.offsetMax = new Vector2(-14f, -120f);

            var h = _tripBanner.AddComponent<HorizontalLayoutGroup>();
            h.padding = new RectOffset(14, 14, 6, 6);
            h.spacing = 10;
            h.childControlWidth = true;
            h.childControlHeight = true;

            _tripBannerText = CreateText("TripText", _tripBanner.transform, "Na estrada...", 17, FontStyle.Bold, TextMain, TextAnchor.MiddleLeft);
            AddFlex(_tripBannerText.gameObject, 3f);

            var spdBtn = CreateButton("SpeedBtn", _tripBanner.transform, "Relógio 1x", AmberAccent, Color.black, 15, () =>
            {
                gameManager?.ToggleDebugSpeed();
            });
            _tripSpeedLabel = spdBtn.GetComponentInChildren<Text>();
            AddFixedWidth(spdBtn.gameObject, 130f);

            _tripBanner.SetActive(false);
        }

        private void BuildToast(RectTransform parent)
        {
            _toastObj = CreatePanel("Toast", parent, new Color(0.14f, 0.12f, 0.09f, 0.95f));
            var rt = _toastObj.GetComponent<RectTransform>();
            rt.anchorMin = new Vector2(0.08f, 0f);
            rt.anchorMax = new Vector2(0.92f, 0f);
            rt.pivot = new Vector2(0.5f, 0f);
            rt.offsetMin = new Vector2(0f, 108f);
            rt.offsetMax = new Vector2(0f, 166f);

            _toastText = CreateText("ToastLabel", _toastObj.transform, "", 17, FontStyle.Bold, AmberAccent, TextAnchor.MiddleCenter);
            Stretch(_toastText.GetComponent<RectTransform>(), 12f, 6f);
            _toastObj.SetActive(false);
        }

        private void BuildBottomDock(RectTransform parent)
        {
            var dock = CreatePanel("BottomDock", parent, PanelBg);
            var rt = dock.GetComponent<RectTransform>();
            rt.anchorMin = new Vector2(0f, 0f);
            rt.anchorMax = new Vector2(1f, 0f);
            rt.pivot = new Vector2(0.5f, 0f);
            rt.offsetMin = new Vector2(14f, 14f);
            rt.offsetMax = new Vector2(-14f, 94f);

            var h = dock.AddComponent<HorizontalLayoutGroup>();
            h.padding = new RectOffset(10, 10, 10, 10);
            h.spacing = 10;
            h.childControlWidth = true;
            h.childControlHeight = true;
            h.childForceExpandWidth = true;

            CreateButton("BtnVault", dock.transform, "Cofre Real", AmberAccent, Color.black, 18, () => ToggleOnly(_vaultPanel));
            CreateButton("BtnRoutes", dock.transform, "Rotas SP", SkyAccent, Color.white, 18, () => ToggleOnly(_routesPanel));
            CreateButton("BtnRefuel", dock.transform, "Abastecer", CardBg, TextMain, 17, () => gameManager?.RefuelAction());
            CreateButton("BtnWorkshop", dock.transform, "Revisar", CardBg, EmeraldAccent, 17, () => gameManager?.MaintainAction());
            CreateButton("BtnZoom", dock.transform, "Zoom", CardBg, TextMain, 17, () => gameManager?.aerialCamera?.CycleZoomPreset());
        }

        private void BuildVaultPanel(RectTransform parent)
        {
            _vaultPanel = CreatePanel("VaultPanel", parent, PanelBg);
            var rt = _vaultPanel.GetComponent<RectTransform>();
            rt.anchorMin = new Vector2(0.05f, 0.14f);
            rt.anchorMax = new Vector2(0.95f, 0.84f);
            rt.offsetMin = Vector2.zero;
            rt.offsetMax = Vector2.zero;

            var v = _vaultPanel.AddComponent<VerticalLayoutGroup>();
            v.padding = new RectOffset(20, 20, 18, 18);
            v.spacing = 10;
            v.childControlWidth = true;
            v.childControlHeight = false;

            var header = CreateRow("VaultHeader", _vaultPanel.transform, 42f);
            var title = CreateText("Title", header.transform, "Cofre Financeiro Real (1 real = 1 moeda)", 22, FontStyle.Bold, AmberAccent, TextAnchor.MiddleLeft);
            AddFlex(title.gameObject, 3f);
            var close = CreateButton("CloseVault", header.transform, "Fechar", CardBg, TextMain, 16, () => _vaultPanel.SetActive(false));
            AddFixedWidth(close.gameObject, 110f);

            _vaultSummaryText = CreateText("VaultSummary", _vaultPanel.transform, "", 17, FontStyle.Normal, TextMain, TextAnchor.UpperLeft);
            AddFixedHeight(_vaultSummaryText.gameObject, 118f);

            // Motorhome fund quick deposits
            var mhLabel = CreateText("MhLabel", _vaultPanel.transform, "Registrar aporte no Fundo do Motorhome (vira Moedas de Estrada):", 16, FontStyle.Bold, AmberAccent, TextAnchor.MiddleLeft);
            AddFixedHeight(mhLabel.gameObject, 28f);
            var mhRow = CreateRow("MhRow", _vaultPanel.transform, 48f);
            CreateButton("MH10", mhRow.transform, "+R$ 10", AmberAccent, Color.black, 17, () => gameManager?.Finance.DepositMotorhome(10f, "Microaporte diário"));
            CreateButton("MH50", mhRow.transform, "+R$ 50", AmberAccent, Color.black, 17, () => gameManager?.Finance.DepositMotorhome(50f, "Economia do dia"));
            CreateButton("MH100", mhRow.transform, "+R$ 100", AmberAccent, Color.black, 17, () => gameManager?.Finance.DepositMotorhome(100f, "Aporte motorhome"));
            CreateButton("MH500", mhRow.transform, "+R$ 500", AmberAccent, Color.black, 17, () => gameManager?.Finance.DepositMotorhome(500f, "Aporte mensal"));

            // Emergency reserve quick deposits
            var emLabel = CreateText("EmLabel", _vaultPanel.transform, "Registrar aporte na Reserva de Emergência (vira Fichas de Oficina):", 16, FontStyle.Bold, EmeraldAccent, TextAnchor.MiddleLeft);
            AddFixedHeight(emLabel.gameObject, 28f);
            var emRow = CreateRow("EmRow", _vaultPanel.transform, 48f);
            CreateButton("EM10", emRow.transform, "+R$ 10", EmeraldAccent, Color.black, 17, () => gameManager?.Finance.DepositEmergencyReserve(10f, "Microaporte reserva"));
            CreateButton("EM50", emRow.transform, "+R$ 50", EmeraldAccent, Color.black, 17, () => gameManager?.Finance.DepositEmergencyReserve(50f, "Aporte reserva"));
            CreateButton("EM100", emRow.transform, "+R$ 100", EmeraldAccent, Color.black, 17, () => gameManager?.Finance.DepositEmergencyReserve(100f, "Aporte reserva"));
            CreateButton("EM500", emRow.transform, "+R$ 500", EmeraldAccent, Color.black, 17, () => gameManager?.Finance.DepositEmergencyReserve(500f, "Aporte mensal reserva"));

            // Yield & Storm Day
            var spRow = CreateRow("SpecialRow", _vaultPanel.transform, 50f);
            CreateButton("YieldBtn", spRow.transform, "Registrar Rendimento +R$ 50", SkyAccent, Color.white, 16, () => gameManager?.Finance.RecordInvestmentYield(50f));
            CreateButton("StormBtn", spRow.transform, "Dia de Tempestade (Saque R$ 100)", StormAccent, Color.white, 16, () => gameManager?.Finance.WithdrawEmergencyReserve(100f));

            _vaultPanel.SetActive(false);
        }

        private void BuildRoutesPanel(RectTransform parent)
        {
            _routesPanel = CreatePanel("RoutesPanel", parent, PanelBg);
            var rt = _routesPanel.GetComponent<RectTransform>();
            rt.anchorMin = new Vector2(0.05f, 0.14f);
            rt.anchorMax = new Vector2(0.95f, 0.84f);
            rt.offsetMin = Vector2.zero;
            rt.offsetMax = Vector2.zero;

            var v = _routesPanel.AddComponent<VerticalLayoutGroup>();
            v.padding = new RectOffset(20, 20, 18, 18);
            v.spacing = 10;
            v.childControlWidth = true;
            v.childControlHeight = false;

            var header = CreateRow("RoutesHeader", _routesPanel.transform, 42f);
            var title = CreateText("Title", header.transform, "Rotas Reais em São Paulo (Relógio em Tempo Real)", 21, FontStyle.Bold, SkyAccent, TextAnchor.MiddleLeft);
            AddFlex(title.gameObject, 3f);
            var close = CreateButton("CloseRoutes", header.transform, "Fechar", CardBg, TextMain, 16, () => _routesPanel.SetActive(false));
            AddFixedWidth(close.gameObject, 110f);

            _routePreviewText = CreateText("RoutePreview", _routesPanel.transform, "Toque em uma cidade abaixo para calcular a rota real pelas rodovias de São Paulo.", 16, FontStyle.Normal, TextMain, TextAnchor.MiddleLeft);
            AddFixedHeight(_routePreviewText.gameObject, 52f);

            _startTripButton = CreateButton("StartTripBtn", _routesPanel.transform, "Pegar Estrada", AmberAccent, Color.black, 19, () =>
            {
                gameManager?.ConfirmAndStartPreviewRoute();
                _routesPanel.SetActive(false);
            });
            AddFixedHeight(_startTripButton.gameObject, 48f);
            _startTripButton.interactable = false;

            // Grid of real Sao Paulo destinations
            var scrollGo = new GameObject("CityList");
            scrollGo.transform.SetParent(_routesPanel.transform, false);
            AddFixedHeight(scrollGo, 280f);
            _routesGrid = scrollGo.AddComponent<GridLayoutGroup>();
            _routesGrid.cellSize = new Vector2(220f, 54f);
            _routesGrid.spacing = new Vector2(8f, 8f);
            _routesGrid.constraint = GridLayoutGroup.Constraint.FixedColumnCount;
            _routesGrid.constraintCount = 2;

            foreach (var city in SaoPauloCitiesCatalog.Cities)
            {
                var captured = city;
                string label = captured.requiresHighMechanics ? $"{captured.name} (Serra)" : captured.name;
                CreateButton($"Dest_{captured.id}", scrollGo.transform, label, CardBg, TextMain, 15, () =>
                {
                    gameManager?.RequestRoutePreview(captured);
                });
            }

            _routesPanel.SetActive(false);
        }

        private void BuildStartCityModal(RectTransform parent)
        {
            _startCityModal = CreatePanel("StartCityModal", parent, new Color(0.06f, 0.08f, 0.12f, 0.90f));
            var rt = _startCityModal.GetComponent<RectTransform>();
            // Sleek bottom-half sheet so Sao Paulo and the Ducato remain visible behind it!
            rt.anchorMin = new Vector2(0.04f, 0.12f);
            rt.anchorMax = new Vector2(0.96f, 0.52f);
            rt.offsetMin = Vector2.zero;
            rt.offsetMax = Vector2.zero;

            var v = _startCityModal.AddComponent<VerticalLayoutGroup>();
            v.padding = new RectOffset(24, 24, 22, 22);
            v.spacing = 12;
            v.childControlWidth = true;
            v.childControlHeight = false;

            var title = CreateText("WelcomeTitle", _startCityModal.transform, "FreedomHome • Estado Zero: São Paulo", 24, FontStyle.Bold, AmberAccent, TextAnchor.MiddleCenter);
            AddFixedHeight(title.gameObject, 38f);

            var sub = CreateText("WelcomeSub", _startCityModal.transform, "Escolha em qual cidade paulista a sua Ducato 2015 começa a viagem:", 17, FontStyle.Normal, TextMain, TextAnchor.MiddleCenter);
            AddFixedHeight(sub.gameObject, 36f);

            var gridGo = new GameObject("StartCitiesGrid");
            gridGo.transform.SetParent(_startCityModal.transform, false);
            AddFixedHeight(gridGo, 340f);
            _startCityGrid = gridGo.AddComponent<GridLayoutGroup>();
            _startCityGrid.cellSize = new Vector2(220f, 58f);
            _startCityGrid.spacing = new Vector2(10f, 10f);
            _startCityGrid.constraint = GridLayoutGroup.Constraint.FixedColumnCount;
            _startCityGrid.constraintCount = 2;

            foreach (var city in SaoPauloCitiesCatalog.Cities)
            {
                var captured = city;
                CreateButton($"Start_{captured.id}", gridGo.transform, $"{captured.name}\n{captured.regionTag}", CardBg, TextMain, 14, () =>
                {
                    gameManager?.SelectStartingCity(captured);
                    _startCityModal.SetActive(false);
                });
            }

            _startCityModal.SetActive(false);
        }

        private void ToggleOnly(GameObject target)
        {
            bool next = !target.activeSelf;
            if (_vaultPanel != null) _vaultPanel.SetActive(false);
            if (_routesPanel != null) _routesPanel.SetActive(false);
            target.SetActive(next);
            RefreshUI();
        }

        private void RefreshUI()
        {
            if (gameManager == null || gameManager.SaveData == null) return;
            var save = gameManager.SaveData;

            if (_startCityModal != null)
            {
                _startCityModal.SetActive(!save.hasChosenStartCity);
            }

            if (_topCityText != null)
            {
                _topCityText.text = save.activeTrip.isTraveling
                    ? $"Rumo a {save.activeTrip.destinationCityName} • SP"
                    : $"{save.currentCityName} • SP";
            }

            if (_roadCoinsText != null) _roadCoinsText.text = $"Estrada: R$ {save.finance.roadCoins:F0}";
            if (_workshopTokensText != null) _workshopTokensText.text = $"Oficina: R$ {save.finance.workshopTokens:F0}";

            float fuelPct = (save.vehicle.fuelLiters / Mathf.Max(1f, save.vehicle.fuelCapacityLiters)) * 100f;
            if (_fuelText != null) _fuelText.text = $"Tanque: {fuelPct:F0}%";
            if (_mechanicsText != null) _mechanicsText.text = $"Mecânica: {save.vehicle.mechanicsHealth:F0}%";

            if (_timeBtnLabel != null && gameManager.atmosphere != null)
            {
                _timeBtnLabel.text = gameManager.atmosphere.CurrentModeLabel;
            }
            if (_tiltBtnLabel != null && gameManager.atmosphere != null)
            {
                _tiltBtnLabel.text = gameManager.atmosphere.tiltShiftEnabled ? "Maquete: On" : "Maquete: Off";
            }

            if (_tripBanner != null)
            {
                _tripBanner.SetActive(save.activeTrip.isTraveling);
                if (save.activeTrip.isTraveling && _tripBannerText != null)
                {
                    var snap = gameManager.TravelClock.EvaluateNow();
                    TimeSpan rem = TimeSpan.FromSeconds(snap.remainingSeconds);
                    string statePrefix = snap.pausedForLowFuel ? "[PARADO NO POSTO] " : "";
                    _tripBannerText.text = $"{statePrefix}{save.activeTrip.originCityName} -> {save.activeTrip.destinationCityName}  |  {snap.progress01 * 100.0:F1}%  |  Faltam {snap.remainingKm:F1} km ({(int)rem.TotalHours:D2}h{rem.Minutes:D2}m{rem.Seconds:D2}s)";
                    if (_tripSpeedLabel != null)
                    {
                        _tripSpeedLabel.text = gameManager.TravelClock.DebugTimeScale > 1.5 ? "Prévia 60x" : "Relógio 1x";
                    }
                }
            }

            if (_vaultSummaryText != null)
            {
                float totalPct = gameManager.Finance.TotalGoalProgress01 * 100f;
                _vaultSummaryText.text =
                    $"Reserva de Emergência Real: R$ {save.finance.emergencyReserveReal:N0} / R$ {save.finance.emergencyReserveGoal:N0}\n" +
                    $"Fundo do Motorhome Real: R$ {save.finance.motorhomeFundReal:N0} / R$ {save.finance.motorhomeFundGoal:N0}\n" +
                    $"Progresso total das metas: {totalPct:F1}%  |  Rendimentos registrados: R$ {save.finance.totalYieldRecorded:N0}\n" +
                    $"Cidades visitadas em SP: {save.visitedCityIds.Count}  |  Km rodados: {save.vehicle.totalKmDriven:F1} km  |  Backup local ativo";
            }

            if (_routePreviewText != null && _startTripButton != null)
            {
                if (gameManager.IsCalculatingRoute)
                {
                    _routePreviewText.text = $"Calculando rodovias reais até {gameManager.PreviewDestination?.name}...";
                    _startTripButton.interactable = false;
                }
                else if (gameManager.PreviewRoute != null && gameManager.PreviewRoute.success && gameManager.PreviewDestination != null)
                {
                    double km = gameManager.PreviewRoute.distanceMeters / 1000.0;
                    int mins = Mathf.RoundToInt((float)(gameManager.PreviewRoute.durationSeconds / 60.0));
                    double fuelEst = km / TravelClockService.DucatoKmPerLiter;
                    _routePreviewText.text = $"{save.currentCityName} -> {gameManager.PreviewDestination.name}: {km:F1} km  |  Tempo real: {mins / 60}h{mins % 60:D2}min  |  Consumo estimado: {fuelEst:F1}L";
                    _startTripButton.interactable = true;
                }
                else
                {
                    _routePreviewText.text = "Escolha uma cidade destino para calcular a rota real pelas rodovias de São Paulo.";
                    _startTripButton.interactable = false;
                }
            }
        }

        private void ApplySafeArea()
        {
            if (_safeAreaRoot == null) return;
            Rect safe = Screen.safeArea;
            _lastSafeArea = safe;
            _lastScreenSize = new Vector2Int(Screen.width, Screen.height);

            if (Screen.width <= 0 || Screen.height <= 0) return;
            if (_canvasScaler != null)
            {
                bool isLandscape = Screen.width > Screen.height;
                _canvasScaler.referenceResolution = isLandscape ? new Vector2(1950f, 900f) : new Vector2(1080f, 1920f);
                _canvasScaler.matchWidthOrHeight = isLandscape ? 1f : 0f;
                int cols = isLandscape ? 4 : 2;
                float cellW = isLandscape ? 380f : 440f;
                if (_startCityGrid != null)
                {
                    _startCityGrid.constraintCount = cols;
                    _startCityGrid.cellSize = new Vector2(cellW, 60f);
                }
                if (_routesGrid != null)
                {
                    _routesGrid.constraintCount = cols;
                    _routesGrid.cellSize = new Vector2(cellW, 56f);
                }
            }

            Vector2 min = safe.position;
            Vector2 max = safe.position + safe.size;
            min.x /= Screen.width;
            min.y /= Screen.height;
            max.x /= Screen.width;
            max.y /= Screen.height;
            _safeAreaRoot.anchorMin = min;
            _safeAreaRoot.anchorMax = max;
            _safeAreaRoot.offsetMin = Vector2.zero;
            _safeAreaRoot.offsetMax = Vector2.zero;
        }

        // UI Factories
        private GameObject CreatePanel(string name, Transform parent, Color color)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            var img = go.AddComponent<Image>();
            img.color = color;
            return go;
        }

        private GameObject CreateRow(string name, Transform parent, float height)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            var h = go.AddComponent<HorizontalLayoutGroup>();
            h.spacing = 8;
            h.childControlWidth = true;
            h.childControlHeight = true;
            h.childForceExpandWidth = true;
            AddFixedHeight(go, height);
            return go;
        }

        private Text CreateText(string name, Transform parent, string content, int fontSize, FontStyle style, Color color, TextAnchor align)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            var txt = go.AddComponent<Text>();
            txt.font = _font;
            txt.text = content;
            txt.fontSize = fontSize;
            txt.fontStyle = style;
            txt.color = color;
            txt.alignment = align;
            txt.horizontalOverflow = HorizontalWrapMode.Wrap;
            txt.verticalOverflow = VerticalWrapMode.Truncate;
            return txt;
        }

        private Button CreateButton(string name, Transform parent, string label, Color bg, Color fg, int fontSize, Action onClick)
        {
            var go = CreatePanel(name, parent, bg);
            var btn = go.AddComponent<Button>();
            btn.onClick.AddListener(() => onClick?.Invoke());
            var txt = CreateText("Label", go.transform, label, fontSize, FontStyle.Bold, fg, TextAnchor.MiddleCenter);
            Stretch(txt.GetComponent<RectTransform>(), 6f, 4f);
            return btn;
        }

        private static void Stretch(RectTransform rt, float padX = 0f, float padY = 0f)
        {
            rt.anchorMin = Vector2.zero;
            rt.anchorMax = Vector2.one;
            rt.offsetMin = new Vector2(padX, padY);
            rt.offsetMax = new Vector2(-padX, -padY);
        }

        private static void AddFlex(GameObject go, float flex)
        {
            var le = go.AddComponent<LayoutElement>();
            le.flexibleWidth = flex;
        }

        private static void AddFixedWidth(GameObject go, float w)
        {
            var le = go.AddComponent<LayoutElement>();
            le.preferredWidth = w;
            le.minWidth = w;
            le.flexibleWidth = 0f;
        }

        private static void AddFixedHeight(GameObject go, float h)
        {
            var le = go.AddComponent<LayoutElement>();
            le.preferredHeight = h;
            le.minHeight = h;
        }
    }
}
