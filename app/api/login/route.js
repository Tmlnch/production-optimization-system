import { connectMongoDB } from "@/lib/mongodb";
import User from "@/models/user";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

export async function POST(req) {
  try {
    const { phoneNumber, password } = await req.json();

    if (!phoneNumber || !password) {
      return Response.json(
        { message: "Утасны дугаар болон нууц үгээ оруулна уу." },
        { status: 400 }
      );
    }

    await connectMongoDB();

    const user = await User.findOne({ phoneNumber });

    if (!user) {
      return Response.json(
        { message: "Хэрэглэгч олдсонгүй." },
        { status: 404 }
      );
    }

    const isPasswordMatch = await bcrypt.compare(password, user.password);

    if (!isPasswordMatch) {
      return Response.json(
        { message: "Нууц үг буруу байна." },
        { status: 401 }
      );
    }

    const token = jwt.sign(
      {
        userId: user._id,
        phoneNumber: user.phoneNumber,
      },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    return Response.json(
      {
        message: "Нэвтрэлт амжилттай.",
        token,
        user: {
          id: user._id,
          name: user.name,
          phoneNumber: user.phoneNumber,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("LOGIN ERROR:", error);
    return Response.json(
      { message: "Серверийн алдаа гарлаа." },
      { status: 500 }
    );
  }
}