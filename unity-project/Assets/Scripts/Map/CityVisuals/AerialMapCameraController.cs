using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.EnhancedTouch;
using Touch = UnityEngine.InputSystem.EnhancedTouch.Touch;

namespace FreedomHome.Map.CityVisuals
{
    /// <summary>
    /// Cities: Skylines 2 style aerial camera:
    /// - Default pitch 42 deg (adjustable 30..75 deg)
    /// - Free 360 deg orbit rotation + smooth zoom (close follow to city overview)
    /// - Responsive framing for Samsung Galaxy S25 Plus Portrait & Landscape
    /// </summary>
    public sealed class AerialMapCameraController : MonoBehaviour
    {
        public Transform followTarget;

        [Header("Cities: Skylines 2 Framing")]
        [Range(30f, 75f)] public float pitchDegrees = 42f;
        public float yawDegrees = 25f;
        public float distance = 58f;
        public float minDistance = 16f;
        public float maxDistance = 420f;
        public float followSmoothTime = 0.18f;

        [Header("Controls")]
        public float orbitSensitivity = 0.25f;
        public float pitchSensitivity = 0.18f;
        public float zoomSpeedMouse = 8f;
        public float zoomSpeedPinch = 0.18f;

        private Vector3 _currentFocus;
        private Vector3 _focusVelocity;
        private Camera _cam;
        private float _lastPinchDist;

        private void OnEnable()
        {
            EnhancedTouchSupport.Enable();
        }

        private void Start()
        {
            _cam = GetComponent<Camera>();
            if (followTarget != null)
            {
                _currentFocus = followTarget.position + Vector3.up * 1.4f;
            }
            UpdateCameraTransform(true);
        }

        private void LateUpdate()
        {
            HandlePointerInput();
            UpdateResponsiveFov();
            UpdateCameraTransform(false);
        }

        public void FocusOnTargetImmediate()
        {
            if (followTarget != null)
            {
                _currentFocus = followTarget.position + Vector3.up * 1.4f;
            }
            UpdateCameraTransform(true);
        }

        public void CycleZoomPreset()
        {
            if (distance < 36f) distance = 75f;
            else if (distance < 130f) distance = 210f;
            else distance = 24f;
        }

        private void HandlePointerInput()
        {
            if (EventSystem.current != null && EventSystem.current.IsPointerOverGameObject())
            {
                return;
            }

            // Touch controls (Galaxy S25 Plus)
            var touches = Touch.activeTouches;
            if (touches.Count == 1)
            {
                var t = touches[0];
                if (t.phase == UnityEngine.InputSystem.TouchPhase.Moved)
                {
                    yawDegrees += t.delta.x * orbitSensitivity;
                    pitchDegrees = Mathf.Clamp(pitchDegrees - t.delta.y * pitchSensitivity, 30f, 75f);
                }
                _lastPinchDist = 0f;
                return;
            }
            if (touches.Count >= 2)
            {
                float curDist = Vector2.Distance(touches[0].screenPosition, touches[1].screenPosition);
                if (_lastPinchDist > 0.01f)
                {
                    float delta = curDist - _lastPinchDist;
                    distance = Mathf.Clamp(distance - delta * zoomSpeedPinch * (distance * 0.02f), minDistance, maxDistance);
                }
                _lastPinchDist = curDist;
                return;
            }
            _lastPinchDist = 0f;

            // Mouse controls (Editor / Desktop testing)
            var mouse = Mouse.current;
            if (mouse == null) return;

            if (mouse.rightButton.isPressed || mouse.leftButton.isPressed)
            {
                Vector2 delta = mouse.delta.ReadValue();
                yawDegrees += delta.x * orbitSensitivity;
                pitchDegrees = Mathf.Clamp(pitchDegrees - delta.y * pitchSensitivity, 30f, 75f);
            }

            float scrollY = mouse.scroll.ReadValue().y;
            if (Mathf.Abs(scrollY) > 0.01f)
            {
                float step = Mathf.Sign(scrollY) * zoomSpeedMouse * (distance * 0.04f);
                distance = Mathf.Clamp(distance - step, minDistance, maxDistance);
            }
        }

        private void UpdateResponsiveFov()
        {
            if (_cam == null) return;
            bool isPortrait = Screen.height > Screen.width;
            float targetFov = isPortrait ? 52f : 40f;
            _cam.fieldOfView = Mathf.Lerp(_cam.fieldOfView, targetFov, Time.deltaTime * 8f);
        }

        private void UpdateCameraTransform(bool immediate)
        {
            Vector3 desiredFocus = followTarget != null ? followTarget.position + Vector3.up * 1.4f : Vector3.zero;
            if (immediate)
            {
                _currentFocus = desiredFocus;
            }
            else
            {
                _currentFocus = Vector3.SmoothDamp(_currentFocus, desiredFocus, ref _focusVelocity, followSmoothTime);
            }

            Quaternion rot = Quaternion.Euler(pitchDegrees, yawDegrees, 0f);
            Vector3 offset = rot * new Vector3(0f, 0f, -distance);
            transform.position = _currentFocus + offset;
            transform.LookAt(_currentFocus);
        }
    }
}
