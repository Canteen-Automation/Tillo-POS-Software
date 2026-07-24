package com.rit.canteen.sales.service;

import com.razorpay.Order;
import com.razorpay.Payment;
import com.razorpay.RazorpayClient;
import com.razorpay.RazorpayException;
import com.razorpay.Utils;
import org.json.JSONObject;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.Map;

/**
 * Thin wrapper around the official Razorpay Java SDK.
 * Secret key never leaves the server.
 */
@Service
public class RazorpayService {

    private static final Logger log = LoggerFactory.getLogger(RazorpayService.class);

    @Value("${razorpay.key.id:}")
    private String keyId;

    @Value("${razorpay.key.secret:}")
    private String keySecret;

    @Value("${razorpay.webhook.secret:}")
    private String webhookSecret;

    public boolean isConfigured() {
        return keyId != null && !keyId.isBlank()
            && keySecret != null && !keySecret.isBlank();
    }

    public String getKeyId() {
        return keyId;
    }

    public boolean hasWebhookSecret() {
        return webhookSecret != null && !webhookSecret.isBlank();
    }

    private RazorpayClient client() throws RazorpayException {
        if (!isConfigured()) {
            throw new RazorpayException("Razorpay is not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.");
        }
        return new RazorpayClient(keyId, keySecret);
    }

    /**
     * Creates a Razorpay Order for the given INR amount.
     * @param amountInr amount in rupees (e.g. 120.00)
     * @param receipt short unique receipt id (max 40 chars for Razorpay)
     * @param notes optional notes map
     */
    public Order createOrder(BigDecimal amountInr, String receipt, Map<String, String> notes) throws RazorpayException {
        long amountPaise = toPaise(amountInr);
        if (amountPaise < 100) {
            throw new RazorpayException("Minimum payment amount is ₹1.00");
        }

        JSONObject options = new JSONObject();
        options.put("amount", amountPaise);
        options.put("currency", "INR");
        options.put("receipt", receipt != null && receipt.length() > 40 ? receipt.substring(0, 40) : receipt);
        options.put("payment_capture", 1); // auto-capture

        if (notes != null && !notes.isEmpty()) {
            JSONObject notesJson = new JSONObject();
            notes.forEach(notesJson::put);
            options.put("notes", notesJson);
        }

        Order order = client().orders.create(options);
        log.info("Created Razorpay order {} for {} paise", order.get("id"), amountPaise);
        return order;
    }

    /**
     * Verifies checkout signature: HMAC_SHA256(orderId|paymentId, secret)
     */
    public boolean verifyPaymentSignature(String orderId, String paymentId, String signature) {
        if (orderId == null || paymentId == null || signature == null) {
            return false;
        }
        try {
            JSONObject attributes = new JSONObject();
            attributes.put("razorpay_order_id", orderId);
            attributes.put("razorpay_payment_id", paymentId);
            attributes.put("razorpay_signature", signature);
            return Utils.verifyPaymentSignature(attributes, keySecret);
        } catch (Exception e) {
            log.warn("Payment signature verification failed: {}", e.getMessage());
            return false;
        }
    }

    /**
     * Verifies Razorpay webhook signature using X-Razorpay-Signature header.
     */
    public boolean verifyWebhookSignature(String body, String signatureHeader) {
        if (!hasWebhookSecret() || body == null || signatureHeader == null) {
            return false;
        }
        try {
            return Utils.verifyWebhookSignature(body, signatureHeader, webhookSecret);
        } catch (Exception e) {
            log.warn("Webhook signature verification failed: {}", e.getMessage());
            return false;
        }
    }

    /**
     * Fetches payment from Razorpay API to double-check status/amount server-side.
     */
    public Payment fetchPayment(String paymentId) throws RazorpayException {
        return client().payments.fetch(paymentId);
    }

    public boolean isPaymentCaptured(Payment payment) {
        if (payment == null) return false;
        String status = payment.get("status");
        return "captured".equalsIgnoreCase(status) || "authorized".equalsIgnoreCase(status);
    }

    public BigDecimal paymentAmountInr(Payment payment) {
        if (payment == null) return BigDecimal.ZERO;
        Object amountObj = payment.get("amount");
        long paise;
        if (amountObj instanceof Number n) {
            paise = n.longValue();
        } else {
            paise = Long.parseLong(String.valueOf(amountObj));
        }
        return BigDecimal.valueOf(paise).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
    }

    public static long toPaise(BigDecimal amountInr) {
        return amountInr
            .setScale(2, RoundingMode.HALF_UP)
            .multiply(BigDecimal.valueOf(100))
            .setScale(0, RoundingMode.HALF_UP)
            .longValueExact();
    }

    /** Constant-time hex HMAC for any custom checks */
    public String hmacSha256Hex(String data, String secret) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new RuntimeException("HMAC computation failed", e);
        }
    }
}
