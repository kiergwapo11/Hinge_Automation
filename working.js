const {
  touchDown,
  touchUp,
  usleep,
  keepAutoTouchAwake,
} = at

const DEFAULT_TIMEOUT_MS = 20000
const RETRY_SLEEP_MS = 500

const NEXT_IMAGE_PATH = 'Images/next1.png'
const PRECISE_IMAGE_PATH = 'Images/precise1.png'

// Option 1: Lower the threshold (if button not found)
const NEXT_BUTTON_THRESHOLD = 0.95 // Try 0.90, 0.85, 0.80 if needed

const TEXT_OPTIONS = {
  // Keep it conservative for accuracy
  level: 0,
  languages: ['en-US'],
  correct: true,
  debug: false,

}

function sleepMs(ms) {
  usleep(ms * 1000)
}

function tap(x, y) {
  touchDown(0, x, y)
  usleep(16000)
  touchUp(0, x, y)
}

function logInfo(msg, obj) {
  if (typeof obj !== 'undefined') {
    console.log('[Hinge] ' + msg + ' %j', obj)
  } else {
    console.log('[Hinge] ' + msg)
  }
}

function toLower(s) {
  return String(s || '').toLowerCase()
}

function rectCenter(rect) {

  const cx = (rect.topLeft.x + rect.topRight.x) / 2
  const cy = (rect.topLeft.y + rect.bottomLeft.y) / 2
  return { x: cx, y: cy }
}

function bestPointFromFindImageItem(item) {

  if (!item) return null

  if (Array.isArray(item) && item.length >= 2) {
    return { x: item[0], y: item[1] }
  }

  if (typeof item.x === 'number' && typeof item.y === 'number') {
    return { x: item.x, y: item.y }
  }

  if (item.topLeft && item.topRight && item.bottomLeft) {
    return rectCenter(item)
  }

  if (item.rectangle && item.rectangle.topLeft) {
    return rectCenter(item.rectangle)
  }

  return null
}

function matchContains(target) {
  const needle = toLower(target)
  return text => toLower(text).includes(needle)
}

function matchEquals(target) {
  const needle = toLower(target)
  return text => toLower(text) === needle
}

function waitForTextAndTap({ label, matchMethod, timeoutMs = DEFAULT_TIMEOUT_MS, options = {} }) {
  const deadline = Date.now() + timeoutMs
  const mergedOptions = Object.assign({}, TEXT_OPTIONS, options)

  logInfo('Looking for text: "' + label + '"')

  while (Date.now() < deadline) {
    const [result, error] = at.findText(mergedOptions, matchMethod)
    if (error) {
      // Don’t hard-fail; OCR can error sporadically
      logInfo('findText error while searching "' + label + '": ' + String(error))
    } else if (Array.isArray(result) && result.length > 0) {
      const rect = result[0]
      const p = rectCenter(rect)
      logInfo('Found "' + label + '", tapping.')
      tap(p.x, p.y)
      sleepMs(300)
      return true
    }

    sleepMs(RETRY_SLEEP_MS)
  }

  alert('Timeout finding text: ' + label)
  return false
}

function waitForImageAndTap({
  label,
  targetImagePath,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  threshold = 0.95, // Lowered from 0.98 for better matching
  region = null,
  method = 1,
  debug = false,
}) {
  const deadline = Date.now() + timeoutMs

  logInfo('Looking for image: "' + label + '" (' + targetImagePath + ')')

  // Try method 1 first, then method 2 if it fails
  const methodsToTry = method === 1 ? [1, 2] : [method]
  
  for (let m = 0; m < methodsToTry.length; m++) {
    const currentMethod = methodsToTry[m]
    const startTime = Date.now()
    
    while (Date.now() < deadline) {
      const options = {
        targetImagePath,
        count: 1,
        threshold,
        region,
        debug: debug, // Enable debug to see matching areas
        method: currentMethod,
      }

      const [result, error] = at.findImage(options)
      if (error) {
        logInfo('findImage error (method ' + currentMethod + '): ' + String(error))
      } else if (Array.isArray(result) && result.length > 0) {
        const p = bestPointFromFindImageItem(result[0])
        if (p) {
          logInfo('Found image "' + label + '" using method ' + currentMethod + ', tapping.')
          tap(p.x, p.y)
          sleepMs(500)
          return true
        }
      }
      // If we've tried for a while with method 1, try method 2
      if (m === 0 && Date.now() - startTime > timeoutMs / 2) {
        break // Move to next method
      }
      
      sleepMs(RETRY_SLEEP_MS)
    }
  }

  alert('Timeout finding image: ' + label + '\n\nTroubleshooting:\n- Check if Images/next.png exists\n- Try lowering threshold\n- Enable debug mode')
  return false
}

function tapNext(label = 'Next (>)') {
  // Option: Use image matching with Images/next1.png
  // This will try method 1 first, then method 2 if needed
  return waitForImageAndTap({
    label,
    targetImagePath: NEXT_IMAGE_PATH,
    threshold: NEXT_BUTTON_THRESHOLD,
    method: 1, // Will try method 2 automatically if method 1 fails
    debug: false, // Set to true to see debug images if having issues
  })
}
function runFlow() {
  keepAutoTouchAwake(true)


  // 1. Disable notifications
  waitForTextAndTap({ label: 'Disable notifications', matchMethod: matchContains('Disable notifications') })

  // 2. Not now (popup)
  waitForTextAndTap({ label: 'Not now', matchMethod: matchEquals('not now') })

  // 3. Next (>)
  tapNext('Next after Not now')

  // 4. Add more details
  waitForTextAndTap({ label: 'Add more details', matchMethod: matchContains('Add more details') })

  // 5. Precise location (prefer icon image), then Next
  if (!waitForImageAndTap({ label: 'Precise location icon', targetImagePath: PRECISE_IMAGE_PATH, threshold: 0.98 })) {
    waitForTextAndTap({ label: 'Precise location', matchMethod: matchContains('Precise location') })
  }
  tapNext('Next after Precise location')

  // 6. She + Her, then Next
  waitForTextAndTap({ label: 'She', matchMethod: matchEquals('she') })
  waitForTextAndTap({ label: 'Her', matchMethod: matchEquals('her') })
  tapNext('Next after She/Her')

  // 7. Woman, then Next
  waitForTextAndTap({ label: 'Woman', matchMethod: matchContains('Woman') })
  tapNext('Next after Woman')

  // 8. Straight, then Next
  waitForTextAndTap({ label: 'Straight', matchMethod: matchContains('Straight') })
  tapNext('Next after Straight')

  // 9. Men, then Next
  waitForTextAndTap({ label: 'Men', matchMethod: matchEquals('men') })
  tapNext('Next after Men')

  // 10. Monogamy, then Next
  waitForTextAndTap({ label: 'Monogamy', matchMethod: matchContains('Monogamy') })
  tapNext('Next after Monogamy')

  // 11. Short-relationship, open to long (match loosely), then Next
  waitForTextAndTap({
    label: 'Short...open to long',
    matchMethod: text => toLower(text).includes('short') && toLower(text).includes('long'),
  })
  tapNext('Next after Short...open to long')

  // 12. 5’6”, then Next (loose match)
  waitForTextAndTap({ label: "5'6\"", matchMethod: matchContains("5'6") })
  tapNext("Next after 5'6\"")

  // 13. Prefer not to say, then Next
  waitForTextAndTap({ label: 'Prefer not to say', matchMethod: matchContains('Prefer not to say') })
  tapNext('Next after Prefer not to say')

  // 14. Don’t have children, then Next
  waitForTextAndTap({ label: "Don't have children", matchMethod: matchContains("don't have children") })
  tapNext("Next after Don't have children")

  // 15. Open to children, then Next
  waitForTextAndTap({ label: 'Open to children', matchMethod: matchContains('open to children') })
  tapNext('Next after Open to children')

  // 16–19. Next x4
  tapNext('Next 16')
  tapNext('Next 17')
  tapNext('Next 18')
  tapNext('Next 19')

  // 20. Undergrad, then Next
  waitForTextAndTap({ label: 'Undergrad', matchMethod: matchContains('Undergrad') })
  tapNext('Next after Undergrad')

  // 21. Catholic, then Next
  waitForTextAndTap({ label: 'Catholic', matchMethod: matchContains('Catholic') })
  tapNext('Next after Catholic')
  // 22. Not Political, then Next
  waitForTextAndTap({ label: 'Not Political', matchMethod: matchContains('Not Political') })
  tapNext('Next after Not Political')

  // 23. Sometimes, then Next
  waitForTextAndTap({ label: 'Sometimes', matchMethod: matchContains('Sometimes') })
  tapNext('Next after Sometimes')

  // 24–26. No x3, each then Next
  for (let i = 24; i <= 26; i++) {
    waitForTextAndTap({ label: 'No (step ' + i + ')', matchMethod: matchEquals('no') })
    tapNext('Next after No (' + i + ')')
  }

  // 27. Fill out your profile
  waitForTextAndTap({ label: 'Fill out your profile', matchMethod: matchContains('Fill out your profile') })

  alert('Automation finished.')
}

runFlow()